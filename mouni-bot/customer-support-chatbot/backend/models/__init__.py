from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash
db=SQLAlchemy()

class User(db.Model):
    id=db.Column(db.Integer,primary_key=True); name=db.Column(db.String(120),nullable=False)
    email=db.Column(db.String(180),unique=True,nullable=False,index=True); password_hash=db.Column(db.String(255),nullable=False)
    role=db.Column(db.String(20),nullable=False,default="customer"); created_at=db.Column(db.DateTime,default=datetime.utcnow)
    def set_password(self,p): self.password_hash=generate_password_hash(p)
    def check_password(self,p): return check_password_hash(self.password_hash,p)

class Conversation(db.Model):
    id=db.Column(db.Integer,primary_key=True); customer_id=db.Column(db.Integer,db.ForeignKey("user.id"),nullable=False)
    assigned_agent_id=db.Column(db.Integer,db.ForeignKey("user.id")); status=db.Column(db.String(30),default="AI_ACTIVE")
    intent=db.Column(db.String(50),default="GENERAL_QUERY"); sentiment=db.Column(db.String(20),default="Neutral")
    priority=db.Column(db.String(20),default="LOW"); ai_summary=db.Column(db.Text,default="")
    created_at=db.Column(db.DateTime,default=datetime.utcnow); updated_at=db.Column(db.DateTime,default=datetime.utcnow,onupdate=datetime.utcnow)

class Message(db.Model):
    id=db.Column(db.Integer,primary_key=True); conversation_id=db.Column(db.Integer,db.ForeignKey("conversation.id"),nullable=False,index=True)
    sender_id=db.Column(db.Integer,db.ForeignKey("user.id")); sender_type=db.Column(db.String(20),nullable=False)
    content=db.Column(db.Text,nullable=False); created_at=db.Column(db.DateTime,default=datetime.utcnow)

class Ticket(db.Model):
    id=db.Column(db.Integer,primary_key=True); customer_id=db.Column(db.Integer,db.ForeignKey("user.id"),nullable=False)
    conversation_id=db.Column(db.Integer,db.ForeignKey("conversation.id")); subject=db.Column(db.String(200),nullable=False)
    description=db.Column(db.Text); category=db.Column(db.String(60)); priority=db.Column(db.String(20),default="MEDIUM")
    status=db.Column(db.String(30),default="OPEN"); assigned_agent_id=db.Column(db.Integer,db.ForeignKey("user.id"))
    resolution=db.Column(db.Text); created_at=db.Column(db.DateTime,default=datetime.utcnow); updated_at=db.Column(db.DateTime,default=datetime.utcnow,onupdate=datetime.utcnow)

class Order(db.Model):
    id=db.Column(db.Integer,primary_key=True); customer_id=db.Column(db.Integer,db.ForeignKey("user.id"),nullable=False)
    product=db.Column(db.String(160)); quantity=db.Column(db.Integer); price=db.Column(db.Float)
    payment_status=db.Column(db.String(30)); order_status=db.Column(db.String(30)); delivery_status=db.Column(db.String(40))
    order_date=db.Column(db.String(20)); expected_delivery_date=db.Column(db.String(20))

class Product(db.Model):
    id=db.Column(db.Integer,primary_key=True); name=db.Column(db.String(160),unique=True); category=db.Column(db.String(60))
    description=db.Column(db.Text); price=db.Column(db.Float); availability=db.Column(db.Boolean,default=True)
    warranty=db.Column(db.String(100)); specifications=db.Column(db.Text); return_policy=db.Column(db.Text)

class KnowledgeBase(db.Model):
    id=db.Column(db.Integer,primary_key=True); title=db.Column(db.String(180)); category=db.Column(db.String(60)); content=db.Column(db.Text)

class AgentNote(db.Model):
    id=db.Column(db.Integer,primary_key=True); conversation_id=db.Column(db.Integer,db.ForeignKey("conversation.id"),nullable=False)
    agent_id=db.Column(db.Integer,db.ForeignKey("user.id"),nullable=False); content=db.Column(db.Text,nullable=False)
    created_at=db.Column(db.DateTime,default=datetime.utcnow)

class Feedback(db.Model):
    id=db.Column(db.Integer,primary_key=True); conversation_id=db.Column(db.Integer,db.ForeignKey("conversation.id"),nullable=False)
    agent_id=db.Column(db.Integer,db.ForeignKey("user.id")); customer_id=db.Column(db.Integer,db.ForeignKey("user.id"),nullable=False)
    rating=db.Column(db.Integer,nullable=False); feedback=db.Column(db.Text); created_at=db.Column(db.DateTime,default=datetime.utcnow)

class EvaluationResult(db.Model):
    id=db.Column(db.Integer,primary_key=True); test_id=db.Column(db.String(50)); category=db.Column(db.String(50))
    customer_input=db.Column(db.Text); expected=db.Column(db.Text); actual=db.Column(db.Text); passed=db.Column(db.Boolean)
    reason=db.Column(db.Text); response_ms=db.Column(db.Integer); created_at=db.Column(db.DateTime,default=datetime.utcnow)
