"use strict";

const Order      = require("../models/Order");
const Product    = require("../models/Product");
const Cart       = require("../models/Cart");
const User       = require("../models/User");
const paystackAPI = require("../utils/paystack");

if (!Order)       throw new Error("LOAD ERROR: Order model failed in paymentController.js");
if (!Product)     throw new Error("LOAD ERROR: Product model failed in paymentController.js");
if (!Cart)        throw new Error("LOAD ERROR: Cart model failed in paymentController.js");
if (!User)        throw new Error("LOAD ERROR: User model failed in paymentController.js");
if (!paystackAPI) throw new Error("LOAD ERROR: paystack util failed in paymentController.js");


// INITIALIZE PAYMENT
exports.initializePayment = async (req, res) => {

    try {

        const { orderId } = req.body;

        if (!orderId) {
            return res.status(400).json({ message: "orderId is required" });
        }

        const order = await Order.findById(orderId);

        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (order.user.toString() !== req.user.id) {
            return res.status(403).json({ message: "Unauthorized" });
        }

        if (order.orderStatus !== "pending_payment") {
            return res.status(400).json({
                message: "This order has already been paid or is no longer payable"
            });
        }

        const user = await User.findById(req.user.id);

        const response = await paystackAPI.post(
            "/transaction/initialize",
            {
                email:  user.email,
                amount: Math.round(order.totalAmount * 100)
            }
        );

        order.paymentReference = response.data.data.reference;

        await order.save();

        res.json(response.data);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// VERIFY PAYMENT
exports.verifyPayment = async (req, res) => {

    try {

        const { reference } = req.params;

        const response = await paystackAPI.get(
            `/transaction/verify/${reference}`
        );

        const paymentData = response.data.data;

        if (paymentData.status !== "success") {
            return res.status(400).json({ message: "Payment not successful" });
        }

        const order = await Order.findOne({
            paymentReference: reference
        }).populate("items.product");

        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (order.orderStatus !== "pending_payment") {
            return res.json({ message: "Payment already verified" });
        }

        order.orderStatus = "paid_processing";

        await order.save();

        for (const item of order.items) {

            await Product.findByIdAndUpdate(
                item.product._id,
                { $inc: { stockCount: -item.quantity } }
            );

            const product = await Product.findById(item.product._id);
            await product.save();
        }

        await Cart.findOneAndUpdate(
            { user: order.user },
            { items: [] }
        );

        res.json({
            message: "Payment verified successfully",
            orderId: order._id
        });

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};