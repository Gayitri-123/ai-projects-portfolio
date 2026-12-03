from models import db,User,Order,Product,KnowledgeBase


def seed():
    for name, email, role in [
        ("Demo Customer", "customer@example.com", "customer"),
        ("Agent 01", "agent@example.com", "agent"),
        ("Admin", "admin@example.com", "admin"),
    ]:
        user = User.query.filter_by(email=email).first()
        if user is None:
            user = User(name=name, email=email, role=role)
            db.session.add(user)
        user.name = name
        user.role = role
        if not user.password_hash or not user.check_password("Demo123!"):
            user.set_password("Demo123!")
    db.session.flush()

    customer = User.query.filter_by(email="customer@example.com").first()
    if customer and not Order.query.first():
        db.session.add(Order(id=1001,customer_id=customer.id,product="Nova X1 Smartphone",quantity=1,price=699.0,payment_status="PAID",order_status="SHIPPED",delivery_status="OUT_FOR_DELIVERY",order_date="2026-09-25",expected_delivery_date="2026-09-29"))

    if not Product.query.first():
        for x in [
          ("Nova X1 Smartphone","Smartphones",699,"1 year","30-day return"),
          ("AeroBook 14","Laptops",1099,"2 years","30-day return"),
          ("Pulse Pro","Headphones",149,"1 year","30-day return"),
          ("Orbit Watch","Smart Watches",249,"1 year","30-day return"),
          ("TabOne 11","Tablets",499,"1 year","30-day return")]:
            db.session.add(Product(name=x[0],category=x[1],description=f"{x[0]} demo product",price=x[2],availability=True,warranty=x[3],specifications="Demo specifications",return_policy=x[4]))

    if not KnowledgeBase.query.first():
        for title,cat,content in [
          ("Return Policy","returns","Eligible products may be returned within 30 days in demo data. Final approval may require an agent."),
          ("Shipping Policy","delivery","Delivery dates are estimates. Verified order status should be read from the order record."),
          ("Warranty Policy","warranty","Warranty length depends on the product record."),
          ("Payment Methods","payment","Demo store accepts major cards. Payment disputes require agent verification.")
        ]:
            db.session.add(KnowledgeBase(title=title,category=cat,content=content))

    db.session.commit()
