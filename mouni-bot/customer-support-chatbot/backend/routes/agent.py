from flask import Blueprint,request
from flask_jwt_extended import jwt_required,get_jwt,get_jwt_identity
from models import db,Conversation,Message,Ticket,AgentNote,User
agent_bp=Blueprint("agent",__name__)
def allowed():
    return get_jwt().get("role") in ("agent","admin")
@agent_bp.get("/conversations")
@jwt_required()
def conversations():
    if not allowed():return {"error":"Forbidden"},403
    cs=Conversation.query.filter(Conversation.status.in_(["WAITING_FOR_AGENT","AGENT_ACTIVE","WAITING_FOR_CUSTOMER"])).all()
    out=[]
    for c in cs:
        u=User.query.get(c.customer_id)
        out.append({"id":c.id,"customer":u.name,"email":u.email,"status":c.status,"intent":c.intent,"sentiment":c.sentiment,"priority":c.priority,"summary":c.ai_summary,"assigned_agent_id":c.assigned_agent_id})
    return out
@agent_bp.post("/reply")
@jwt_required()
def reply():
    if not allowed():return {"error":"Forbidden"},403
    d=request.get_json() or {}; c=Conversation.query.get_or_404(d.get("conversation_id")); aid=int(get_jwt_identity())
    if not c.assigned_agent_id:c.assigned_agent_id=aid
    if c.assigned_agent_id!=aid and get_jwt().get("role")!="admin":return {"error":"Conversation assigned to another agent"},409
    c.status="AGENT_ACTIVE"; db.session.add(Message(conversation_id=c.id,sender_id=aid,sender_type="agent",content=d.get("message",""))); db.session.commit(); return {"status":c.status}
@agent_bp.post("/note")
@jwt_required()
def note():
    if not allowed():return {"error":"Forbidden"},403
    d=request.get_json() or {}; n=AgentNote(conversation_id=d["conversation_id"],agent_id=int(get_jwt_identity()),content=d["content"]); db.session.add(n); db.session.commit()
    return {"message":"Internal note saved"},201
@agent_bp.patch("/conversation/<int:i>")
@jwt_required()
def update(i):
    if not allowed():return {"error":"Forbidden"},403
    c=Conversation.query.get_or_404(i); d=request.get_json() or {}
    for k in ("status","priority","assigned_agent_id"):
        if k in d:setattr(c,k,d[k])
    db.session.commit(); return {"id":c.id,"status":c.status,"priority":c.priority}
@agent_bp.get("/tickets")
@jwt_required()
def tickets():
    if not allowed():return {"error":"Forbidden"},403
    return [{"id":t.id,"subject":t.subject,"priority":t.priority,"status":t.status,"conversation_id":t.conversation_id} for t in Ticket.query.order_by(Ticket.updated_at.desc()).all()]
