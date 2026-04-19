from flask import Flask, request, jsonify, session, redirect, render_template
import json, uuid, random, time, os

app = Flask(__name__)
app.secret_key = "supersecretkey123"
DB_FILE = "db.json"

def read_db():
    with open(DB_FILE, "r") as f:
        return json.load(f)

def write_db(data):
    with open(DB_FILE, "w") as f:
        json.dump(data, f, indent=2)

# ─── AUTH ───────────────────────────────────────────
@app.route("/")
def index():
    if session.get("user"):
        return redirect("/dashboard")
    return redirect("/register")

@app.route("/register")
def register_page():
    return render_template("register.html")

@app.route("/send-otp", methods=["POST"])
def send_otp():
    data = request.json
    phone = data.get("phone", "").strip()
    first_name = data.get("first_name", "").strip()
    last_name = data.get("last_name", "").strip()

    if not phone or not first_name or not last_name:
        return jsonify({"error": "Barcha maydonlarni to'ldiring"}), 400

    otp = str(random.randint(100000, 999999))
    session["otp"] = otp
    session["otp_time"] = time.time()
    session["otp_attempts"] = 0
    session["pending_user"] = {
        "phone": phone,
        "first_name": first_name,
        "last_name": last_name
    }

    # SMS o'rniga konsolda chiqarish
    print(f"\n{'='*40}")
    print(f"📱 OTP CODE for {phone}: {otp}")
    print(f"{'='*40}\n")

    return jsonify({"message": "Kod yuborildi (konsolni tekshiring)"})

@app.route("/verify-otp", methods=["POST"])
def verify_otp():
    data = request.json
    entered = data.get("otp", "").strip()

    if not session.get("otp"):
        return jsonify({"error": "Avval kod so'rang"}), 400

    if time.time() - session["otp_time"] > 120:
        return jsonify({"error": "Kod muddati o'tdi, qayta yuboring"}), 400

    session["otp_attempts"] = session.get("otp_attempts", 0) + 1
    if session["otp_attempts"] > 3:
        return jsonify({"error": "Juda ko'p urinish, qayta yuboring"}), 429

    if entered != session["otp"]:
        return jsonify({"error": "Noto'g'ri kod"}), 400

    db = read_db()
    user = session["pending_user"]
    user["id"] = str(uuid.uuid4())
    user["registered_at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    db["users"].append(user)
    write_db(db)

    session["user"] = user
    session.pop("otp", None)

    return jsonify({"message": "Muvaffaqiyatli!", "redirect": "/dashboard"})

@app.route("/dashboard")
def dashboard():
    if not session.get("user"):
        return redirect("/register")
    return render_template("dashboard.html", user=session["user"])

@app.route("/logout")
def logout():
    session.clear()
    return redirect("/register")

# ─── PRODUCTS API ────────────────────────────────────
@app.route("/api/products", methods=["GET"])
def get_products():
    return jsonify(read_db()["products"])

@app.route("/api/products", methods=["POST"])
def add_product():
    db = read_db()
    p = request.json
    p["id"] = str(uuid.uuid4())
    db["products"].append(p)
    write_db(db)
    return jsonify(p)

@app.route("/api/products/<pid>", methods=["PUT"])
def edit_product(pid):
    db = read_db()
    for i, p in enumerate(db["products"]):
        if p["id"] == pid:
            request.json["id"] = pid
            db["products"][i] = request.json
            write_db(db)
            return jsonify(db["products"][i])
    return jsonify({"error": "Topilmadi"}), 404

@app.route("/api/products/<pid>", methods=["DELETE"])
def delete_product(pid):
    db = read_db()
    db["products"] = [p for p in db["products"] if p["id"] != pid]
    write_db(db)
    return jsonify({"message": "O'chirildi"})

# ─── ORDERS API ──────────────────────────────────────
@app.route("/api/orders", methods=["GET"])
def get_orders():
    return jsonify(read_db()["orders"])

@app.route("/api/orders", methods=["POST"])
def add_order():
    db = read_db()
    o = request.json
    o["id"] = str(uuid.uuid4())
    o["status"] = "Yangi"
    o["date"] = time.strftime("%Y-%m-%d %H:%M")
    db["orders"].append(o)
    write_db(db)
    return jsonify(o)

@app.route("/api/orders/<oid>/status", methods=["PUT"])
def update_order_status(oid):
    db = read_db()
    for o in db["orders"]:
        if o["id"] == oid:
            o["status"] = request.json.get("status")
            write_db(db)
            return jsonify(o)
    return jsonify({"error": "Topilmadi"}), 404

if __name__ == "__main__":
    app.run(debug=True)