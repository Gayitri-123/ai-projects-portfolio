import os, re, requests
from models import Order, Product, KnowledgeBase

INTENTS={
"HUMAN_AGENT_REQUEST":["human","agent","representative","person"],
"ORDER_STATUS":["where is my order","order status","track order"],
"ORDER_CANCEL":["cancel my order","cancel order"],
"RETURN_REQUEST":["return","send back"],
"REFUND_REQUEST":["refund"],
"DELIVERY_DELAY":["late","delayed","delivery delay"],
"DAMAGED_PRODUCT":["damaged","broken","cracked"],
"WRONG_PRODUCT":["wrong product","wrong item"],
"PAYMENT_FAILED":["payment failed","payment deducted","charged but"],
"WARRANTY":["warranty","guarantee"],
"TECHNICAL_SUPPORT":["not working","stopped working","technical"],
"PRODUCT_AVAILABILITY":["available","in stock"],
"PRODUCT_INFORMATION":["specification","specs","product information"],
"COMPLAINT":["complaint","terrible","unacceptable"]
}
def detect_intent(text):
    t=text.lower()
    for intent,keys in INTENTS.items():
        if any(k in t for k in keys): return intent
    return "GENERAL_QUERY"

def sentiment(text):
    t=text.lower()
    if any(x in t for x in ["urgent","immediately","emergency"]): return "Urgent"
    if any(x in t for x in ["angry","furious","unacceptable","worst"]): return "Angry"
    if any(x in t for x in ["frustrated","annoyed","again","still not"]): return "Frustrated"
    if any(x in t for x in ["thanks","great","helpful"]): return "Positive"
    return "Neutral"

def priority(intent,sent):
    if sent in ("Angry","Urgent") or intent in ("DAMAGED_PRODUCT","PAYMENT_FAILED","REFUND_REQUEST"): return "HIGH" if sent!="Urgent" else "URGENT"
    if intent in ("DELIVERY_DELAY","RETURN_REQUEST","TECHNICAL_SUPPORT"): return "MEDIUM"
    return "LOW"

def grounded_context(text, customer_id):
    m=re.search(r"#?(\d{3,})",text)
    if m:
        o=Order.query.filter_by(id=int(m.group(1)),customer_id=customer_id).first()
        if o: return f"Verified order #{o.id}: product={o.product}, order_status={o.order_status}, delivery_status={o.delivery_status}, payment_status={o.payment_status}, expected_delivery={o.expected_delivery_date}"
    products=Product.query.all()
    for p in products:
        if p.name.lower() in text.lower() or p.category.lower() in text.lower():
            return f"Verified product: {p.name}; {p.description}; price={p.price}; availability={p.availability}; warranty={p.warranty}; return_policy={p.return_policy}"
    for k in KnowledgeBase.query.all():
        if any(w in text.lower() for w in k.title.lower().split() if len(w)>4):
            return f"Knowledge article: {k.title}: {k.content}"
    return ""

def _format_history(conversation_history):
    if not conversation_history:
        return ""
    history = []
    for turn in conversation_history[-8:]:
        if isinstance(turn, dict):
            role = str(turn.get("role", "user")).lower()
            content = str(turn.get("content", "")).strip()
        else:
            role = getattr(turn, "sender_type", "customer")
            content = str(getattr(turn, "content", "")).strip()
        if not content:
            continue
        speaker = "Customer" if role in ("customer", "user") else "AI"
        history.append(f"{speaker}: {content}")
    return "\n".join(history)


def _is_basic_greeting(text):
    clean = text.strip().lower()
    if not clean:
        return False
    greetings = {"hi", "hello", "hey", "hey there", "hii", "hiii", "greetings", "good morning", "good afternoon", "good evening"}
    return clean in greetings or clean.startswith(tuple(["hi ", "hello ", "hey ", "hii ", "hey there "]))


def generate_reply(text, customer_id, conversation_history=None):
    intent=detect_intent(text); sent=sentiment(text); pri=priority(intent,sent); ctx=grounded_context(text,customer_id)
    explicit_human = intent=="HUMAN_AGENT_REQUEST"
    discovery_keywords = ["charged", "deducted", "not received", "fraud", "stolen", "scam", "duplicate charge", "money taken", "charged me twice"]
    high_risk = sent in ("Angry","Urgent") or (intent in ("PAYMENT_FAILED","TECHNICAL_SUPPORT") and not ctx) or any(k in text.lower() for k in discovery_keywords)
    escalate = explicit_human or high_risk
    if escalate: return {"reply":"Connecting you with a support agent...","intent":intent,"sentiment":sent,"priority":pri,"escalate":True}
    if _is_basic_greeting(text):
        return {"reply":"Hi! I’m here to help with orders, returns, refunds, product questions, warranty checks, and shipping updates. What can I help you with today?","intent":"GENERAL_QUERY","sentiment":sent,"priority":pri,"escalate":False}

    provider=os.getenv("AI_PROVIDER","mock").lower(); history_text=_format_history(conversation_history)
    prompt=f"""You are a helpful customer-support assistant for an online store.
Use the verified order/product context when available, but do not invent facts.
If there is no verified context, answer in a natural, helpful way and suggest the best next step.
Conversation history:
{history_text if history_text else 'No previous messages.'}
Verified context: {ctx if ctx else 'No verified product/order context available.'}
Customer: {text}
Answer in plain English, keep it concise, and avoid saying you are unable to help unless the request is truly urgent or risky.
"""
    if provider=="mock":
        if ctx:
            if history_text:
                return {"reply":f"Thanks for the follow-up. Based on the conversation and the verified context, I can help with this: {ctx}","intent":intent,"sentiment":sent,"priority":pri,"escalate":False}
            return {"reply":ctx,"intent":intent,"sentiment":sent,"priority":pri,"escalate":False}
        return {"reply":"I can help with orders, returns, refunds, and product questions. Please tell me what you need help with and I’ll guide you through it.","intent":intent,"sentiment":sent,"priority":pri,"escalate":False}
    try:
        if provider=="gemini":
            key=os.getenv("GEMINI_API_KEY","").strip()
            if not key:
                raise ValueError("GEMINI_API_KEY is missing")
            model=os.getenv("GEMINI_MODEL","gemini-3.8-flash")
            payload={"contents":[{"role":"user","parts":[{"text":prompt}]}],"generationConfig":{"temperature":0.35,"topP":0.9}};
            last_error = None
            for _ in range(2):
                try:
                    r=requests.post(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}",json=payload,timeout=20)
                    if r.status_code == 503:
                        last_error = r.text
                        continue
                    r.raise_for_status()
                    data=r.json();
                    if not data.get("candidates"):
                        raise ValueError("Gemini returned no candidates")
                    reply=data["candidates"][0]["content"]["parts"][0]["text"]
                    return {"reply":reply,"intent":intent,"sentiment":sent,"priority":pri,"escalate":False}
                except Exception as e:
                    last_error = str(e)
            raise RuntimeError(last_error or "Gemini request failed")
        elif provider=="claude":
            key=os.getenv("ANTHROPIC_API_KEY")
            r=requests.post("https://api.anthropic.com/v1/messages",headers={"x-api-key":key,"anthropic-version":"2023-06-01","content-type":"application/json"},json={"model":"claude-sonnet-4-5","max_tokens":500,"messages":[{"role":"user","content":prompt}]},timeout=15); r.raise_for_status()
            reply=r.json()["content"][0]["text"]
            return {"reply":reply,"intent":intent,"sentiment":sent,"priority":pri,"escalate":False}
        else: raise ValueError("Unsupported AI_PROVIDER")
    except Exception:
        if ctx:
            return {"reply":f"I found the relevant support context, and the quickest next step is: {ctx}","intent":intent,"sentiment":sent,"priority":pri,"escalate":False}
        return {"reply":"I can help with orders, returns, refunds, and product questions. Please tell me the issue and I’ll guide you through the fastest next step.","intent":intent,"sentiment":sent,"priority":"MEDIUM","escalate":False}


def generate_reply_traced(text, customer_id, conversation_history=None):
    """generate_reply plus a testing trace: the verified context the reply was grounded in."""
    out=generate_reply(text,customer_id,conversation_history=conversation_history)
    return {**out,"trace":{"context":grounded_context(text,customer_id)}}
