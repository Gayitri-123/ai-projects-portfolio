from flask import Blueprint,request
from flask_jwt_extended import jwt_required,get_jwt_identity
from models import db,Conversation,Message,Ticket,Order,Product,Feedback
from services.ai import generate_reply,generate_reply_traced
api_bp=Blueprint("api",__name__)
def cid(): return int(get_jwt_identity())
@api_bp.post("/chat")
@jwt_required()
def chat():
    d=request.get_json() or {}; text=(d.get("message") or "").strip(); conversation_id=d.get("conversation_id")
    if not text:return {"error":"Message cannot be empty"},400
    if conversation_id:
        c=Conversation.query.filter_by(id=conversation_id,customer_id=cid()).first_or_404()
    else:
        c=Conversation.query.filter_by(customer_id=cid()).order_by(Conversation.updated_at.desc()).first()
        if c and c.status not in ("AI_ACTIVE","WAITING_FOR_CUSTOMER"):
            c=None
        if c is None:
            c=Conversation(customer_id=cid()); db.session.add(c); db.session.flush()
    return handle(c,text)
@api_bp.post("/conversations/<int:i>/message")
@jwt_required()
def message(i):
    c=Conversation.query.filter_by(id=i,customer_id=cid()).first_or_404()
    return handle(c,(request.get_json() or {}).get("message","").strip())
def handle(c,text):
    if not text:return {"error":"Message cannot be empty"},400
    db.session.add(Message(conversation_id=c.id,sender_id=cid(),sender_type="customer",content=text))
    if c.status in ("AGENT_ACTIVE","WAITING_FOR_AGENT"):
        db.session.commit(); return {"conversation_id":c.id,"status":c.status,"reply":None}
    history = Message.query.filter_by(conversation_id=c.id).order_by(Message.created_at.asc()).all()
    history_data = [{"role": "customer" if m.sender_type == "customer" else "ai", "content": m.content} for m in history]
    debug=bool((request.get_json(silent=True) or {}).get("debug"))  # testing: also return a trace
    out=(generate_reply_traced if debug else generate_reply)(text,cid(),conversation_history=history_data); c.intent=out["intent"]; c.sentiment=out["sentiment"]; c.priority=out["priority"]
    c.status="WAITING_FOR_AGENT" if out["escalate"] else "AI_ACTIVE"
    if out["escalate"]:
        c.ai_summary=f"Customer needs help. Intent: {c.intent}. Sentiment: {c.sentiment}. Latest issue: {text[:300]}"
        if not Ticket.query.filter_by(conversation_id=c.id).first():
            db.session.add(Ticket(customer_id=cid(),conversation_id=c.id,subject=c.intent.replace("_"," ").title(),description=text,category=c.intent,priority=c.priority))
    db.session.add(Message(conversation_id=c.id,sender_type="ai",content=out["reply"])); db.session.commit()
    return {"conversation_id":c.id,"status":c.status,**out}
@api_bp.get("/conversations")
@jwt_required()
def conversations():
    cs=Conversation.query.filter_by(customer_id=cid()).order_by(Conversation.updated_at.desc()).all()
    return [{"id":c.id,"status":c.status,"intent":c.intent,"priority":c.priority,"updated_at":c.updated_at.isoformat()} for c in cs]
@api_bp.get("/conversations/<int:i>")
@jwt_required()
def conversation(i):
    c=Conversation.query.filter_by(id=i,customer_id=cid()).first_or_404()
    ms=Message.query.filter_by(conversation_id=i).order_by(Message.created_at).all()
    return {"id":c.id,"status":c.status,"messages":[{"sender":m.sender_type,"content":m.content,"time":m.created_at.isoformat()} for m in ms]}
@api_bp.post("/conversations/<int:i>/escalate")
@jwt_required()
def escalate(i):
    c=Conversation.query.filter_by(id=i,customer_id=cid()).first_or_404(); c.status="WAITING_FOR_AGENT"; c.priority="HIGH"
    if not Ticket.query.filter_by(conversation_id=i).first(): db.session.add(Ticket(customer_id=cid(),conversation_id=i,subject="Human agent requested",priority="HIGH"))
    db.session.commit(); return {"status":c.status}
@api_bp.get("/tickets")
@jwt_required()
def tickets():
    xs=Ticket.query.filter_by(customer_id=cid()).all(); return [{"id":x.id,"subject":x.subject,"status":x.status,"priority":x.priority} for x in xs]
@api_bp.get("/orders/<int:i>")
@jwt_required()
def order(i):
    o=Order.query.filter_by(id=i,customer_id=cid()).first_or_404(); return {"id":o.id,"product":o.product,"status":o.order_status,"delivery":o.delivery_status,"expected":o.expected_delivery_date}
@api_bp.get("/products")
@jwt_required()
def products():
    return [{"id":p.id,"name":p.name,"category":p.category,"price":p.price,"available":p.availability} for p in Product.query.all()]
@api_bp.post("/feedback")
@jwt_required()
def feedback():
    d=request.get_json() or {}; rating=int(d.get("rating",0))
    if rating not in range(1,6):return {"error":"Rating must be 1-5"},400
    f=Feedback(conversation_id=d["conversation_id"],customer_id=cid(),agent_id=d.get("agent_id"),rating=rating,feedback=d.get("feedback")); db.session.add(f); db.session.commit(); return {"message":"Thank you"},201
