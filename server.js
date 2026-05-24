"use strict";

const express  = require("express");
const dotenv   = require("dotenv");
const cors     = require("cors");
const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");
const jwt      = require("jsonwebtoken");
const axios    = require("axios");

dotenv.config();

mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDB Connected"))
    .catch(err => { console.error(err.message); process.exit(1); });

const userSchema = new mongoose.Schema({
    name:     { type: String, required: true, trim: true },
    email:    { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role:     { type: String, enum: ["customer","admin"], default: "customer" }
}, { timestamps: true });
const User = mongoose.models.User || mongoose.model("User", userSchema);

const productSchema = new mongoose.Schema({
    title:              { type: String, required: true, trim: true },
    description:        { type: String, required: true, trim: true },
    price:              { type: Number, required: true, min: 0 },
    category:           { type: String, required: true, trim: true },
    stockCount:         { type: Number, required: true, default: 0, min: 0 },
    availabilityStatus: { type: String, enum: ["In Stock","Out of Stock"], default: "In Stock" }
}, { timestamps: true });
productSchema.pre("save", function(next) {
    this.availabilityStatus = this.stockCount <= 0 ? "Out of Stock" : "In Stock";
    next();
});
const Product = mongoose.models.Product || mongoose.model("Product", productSchema);

const cartSchema = new mongoose.Schema({
    user:  { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    items: [{
        product:  { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        quantity: { type: Number, default: 1, min: 1 }
    }]
}, { timestamps: true });
const Cart = mongoose.models.Cart || mongoose.model("Cart", cartSchema);

const orderSchema = new mongoose.Schema({
    user:  { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: [{
        product:  { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        quantity: { type: Number, required: true, min: 1 },
        price:    { type: Number, required: true, min: 0 }
    }],
    totalAmount:      { type: Number, required: true, min: 0 },
    orderStatus:      { type: String, enum: ["pending_payment","paid_processing","shipped","delivered"], default: "pending_payment" },
    paymentReference: { type: String, default: null }
}, { timestamps: true });
const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);

const paystackAPI = axios.create({
    baseURL: "https://api.paystack.co",
    headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json"
    }
});

const authMiddleware = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) return res.status(401).json({ message: "No token" });
        const token = authHeader.split(" ")[1];
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (e) { res.status(401).json({ message: "Invalid token" }); }
};

const adminMiddleware = (req, res, next) => {
    if (req.user.role !== "admin") return res.status(403).json({ message: "Admin access only" });
    next();
};

const app = express();
app.use(express.json());
app.use(cors());

const authRouter = express.Router();
authRouter.post("/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password) return res.status(400).json({ message: "All fields are required" });
        if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
        if (await User.findOne({ email: email.toLowerCase().trim() })) return res.status(400).json({ message: "User already exists" });
        const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), password: await bcrypt.hash(password, 10) });
        const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });
        res.status(201).json({ token, user: { _id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (e) { res.status(500).json({ message: e.message }); }
});
authRouter.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ message: "Email and password required" });
        const user = await User.findOne({ email: email.toLowerCase().trim() });
        if (!user || !(await bcrypt.compare(password, user.password))) return res.status(400).json({ message: "Invalid credentials" });
        const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });
        res.json({ token, user: { _id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (e) { res.status(500).json({ message: e.message }); }
});
app.use("/api/auth", authRouter);

const productRouter = express.Router();
productRouter.get("/", async (req, res) => {
    try { res.json(await Product.find()); }
    catch (e) { res.status(500).json({ message: e.message }); }
});
productRouter.get("/:id", async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).json({ message: "Product not found" });
        res.json(product);
    } catch (e) { res.status(500).json({ message: e.message }); }
});
productRouter.post("/", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const { title, description, price, category, stockCount } = req.body;
        if (!title || !description || price == null || !category || stockCount == null)
            return res.status(400).json({ message: "title, description, price, category and stockCount are all required" });
        res.status(201).json(await Product.create({ title, description, price, category, stockCount }));
    } catch (e) { res.status(500).json({ message: e.message }); }
});
productRouter.put("/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).json({ message: "Product not found" });
        ["title","description","price","category","stockCount"].forEach(f => { if (req.body[f] != null) product[f] = req.body[f]; });
        await product.save();
        res.json(product);
    } catch (e) { res.status(500).json({ message: e.message }); }
});
productRouter.delete("/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).json({ message: "Product not found" });
        await product.deleteOne();
        res.json({ message: "Product deleted" });
    } catch (e) { res.status(500).json({ message: e.message }); }
});
app.use("/api/products", productRouter);

const cartRouter = express.Router();
cartRouter.post("/add", authMiddleware, async (req, res) => {
    try {
        const { productId, quantity } = req.body;
        if (!productId || !quantity || quantity < 1) return res.status(400).json({ message: "productId and a quantity of at least 1 are required" });
        const product = await Product.findById(productId);
        if (!product) return res.status(404).json({ message: "Product not found" });
        if (product.stockCount <= 0) return res.status(400).json({ message: "Product is out of stock" });
        let cart = await Cart.findOne({ user: req.user.id });
        if (!cart) cart = await Cart.create({ user: req.user.id, items: [] });
        const existing = cart.items.find(i => i.product.toString() === productId);
        if (existing) {
            const newQty = existing.quantity + quantity;
            if (newQty > product.stockCount) return res.status(400).json({ message: `Only ${product.stockCount} units available. You already have ${existing.quantity} in your cart.` });
            existing.quantity = newQty;
        } else {
            if (quantity > product.stockCount) return res.status(400).json({ message: `Insufficient stock. Only ${product.stockCount} units available.` });
            cart.items.push({ product: productId, quantity });
        }
        await cart.save();
        await cart.populate("items.product");
        res.json(cart);
    } catch (e) { res.status(500).json({ message: e.message }); }
});
cartRouter.get("/", authMiddleware, async (req, res) => {
    try {
        const cart = await Cart.findOne({ user: req.user.id }).populate("items.product");
        res.json(cart || { user: req.user.id, items: [] });
    } catch (e) { res.status(500).json({ message: e.message }); }
});
cartRouter.put("/update", authMiddleware, async (req, res) => {
    try {
        const { productId, quantity } = req.body;
        if (!productId || quantity == null || quantity < 1) return res.status(400).json({ message: "productId and a quantity of at least 1 are required" });
        const product = await Product.findById(productId);
        if (!product) return res.status(404).json({ message: "Product not found" });
        if (quantity > product.stockCount) return res.status(400).json({ message: `Insufficient stock. Only ${product.stockCount} units available.` });
        const cart = await Cart.findOne({ user: req.user.id });
        if (!cart) return res.status(404).json({ message: "Cart not found" });
        const item = cart.items.find(i => i.product.toString() === productId);
        if (!item) return res.status(404).json({ message: "Item not found in cart" });
        item.quantity = quantity;
        await cart.save();
        await cart.populate("items.product");
        res.json(cart);
    } catch (e) { res.status(500).json({ message: e.message }); }
});
cartRouter.delete("/remove/:productId", authMiddleware, async (req, res) => {
    try {
        const cart = await Cart.findOne({ user: req.user.id });
        if (!cart) return res.status(404).json({ message: "Cart not found" });
        cart.items = cart.items.filter(i => i.product.toString() !== req.params.productId);
        await cart.save();
        await cart.populate("items.product");
        res.json(cart);
    } catch (e) { res.status(500).json({ message: e.message }); }
});
app.use("/api/cart", cartRouter);

const orderRouter = express.Router();
orderRouter.post("/create", authMiddleware, async (req, res) => {
    try {
        const cart = await Cart.findOne({ user: req.user.id }).populate("items.product");
        if (!cart || cart.items.length === 0) return res.status(400).json({ message: "Cart is empty" });
        for (const item of cart.items) {
            if (!item.product) return res.status(400).json({ message: "One or more products in your cart no longer exist" });
            if (item.quantity > item.product.stockCount) return res.status(400).json({ message: `Insufficient stock for "${item.product.title}". Only ${item.product.stockCount} unit(s) available.` });
        }
        const items = cart.items.map(i => ({ product: i.product._id, quantity: i.quantity, price: i.product.price }));
        const totalAmount = items.reduce((acc, i) => acc + i.price * i.quantity, 0);
        const order = await Order.create({ user: req.user.id, items, totalAmount });
        res.status(201).json(order);
    } catch (e) { res.status(500).json({ message: e.message }); }
});
orderRouter.get("/my-orders", authMiddleware, async (req, res) => {
    try { res.json(await Order.find({ user: req.user.id }).populate("items.product")); }
    catch (e) { res.status(500).json({ message: e.message }); }
});
app.use("/api/orders", orderRouter);

const paymentRouter = express.Router();
paymentRouter.post("/initialize", authMiddleware, async (req, res) => {
    try {
        const { orderId } = req.body;
        if (!orderId) return res.status(400).json({ message: "orderId is required" });
        const order = await Order.findById(orderId);
        if (!order) return res.status(404).json({ message: "Order not found" });
        if (order.user.toString() !== req.user.id) return res.status(403).json({ message: "Unauthorized" });
        if (order.orderStatus !== "pending_payment") return res.status(400).json({ message: "This order has already been paid or is no longer payable" });
        const user = await User.findById(req.user.id);
        const response = await paystackAPI.post("/transaction/initialize", { email: user.email, amount: Math.round(order.totalAmount * 100) });
        order.paymentReference = response.data.data.reference;
        await order.save();
        res.json(response.data);
    } catch (e) { res.status(500).json({ message: e.message }); }
});
paymentRouter.get("/verify/:reference", async (req, res) => {
    try {
        const { reference } = req.params;
        const response = await paystackAPI.get(`/transaction/verify/${reference}`);
        if (response.data.data.status !== "success") return res.status(400).json({ message: "Payment not successful" });
        const order = await Order.findOne({ paymentReference: reference }).populate("items.product");
        if (!order) return res.status(404).json({ message: "Order not found" });
        if (order.orderStatus !== "pending_payment") return res.json({ message: "Payment already verified" });
        order.orderStatus = "paid_processing";
        await order.save();
        for (const item of order.items) {
            await Product.findByIdAndUpdate(item.product._id, { $inc: { stockCount: -item.quantity } });
            const p = await Product.findById(item.product._id);
            await p.save();
        }
        await Cart.findOneAndUpdate({ user: order.user }, { items: [] });
        res.json({ message: "Payment verified successfully", orderId: order._id });
    } catch (e) { res.status(500).json({ message: e.message }); }
});
app.use("/api/payment", paymentRouter);

app.get("/", (req, res) => res.json({ message: "Ecommerce API is running" }));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
