"use strict";

const Cart  = require("../models/Cart");
const Order = require("../models/Order");

if (!Cart)  throw new Error("LOAD ERROR: Cart model failed in orderController.js");
if (!Order) throw new Error("LOAD ERROR: Order model failed in orderController.js");


// CREATE ORDER
exports.createOrder = async (req, res) => {

    try {

        const cart = await Cart.findOne({
            user: req.user.id
        }).populate("items.product");

        if (!cart || cart.items.length === 0) {
            return res.status(400).json({ message: "Cart is empty" });
        }

        for (const item of cart.items) {

            if (!item.product) {
                return res.status(400).json({
                    message: "One or more products in your cart no longer exist"
                });
            }

            if (item.quantity > item.product.stockCount) {
                return res.status(400).json({
                    message: `Insufficient stock for "${item.product.title}". ` +
                             `Only ${item.product.stockCount} unit(s) available.`
                });
            }
        }

        const items = cart.items.map(item => ({
            product:  item.product._id,
            quantity: item.quantity,
            price:    item.product.price
        }));

        const totalAmount = items.reduce(
            (acc, item) => acc + item.price * item.quantity,
            0
        );

        const order = await Order.create({
            user: req.user.id,
            items,
            totalAmount
        });

        res.status(201).json(order);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// GET USER ORDERS
exports.getMyOrders = async (req, res) => {

    try {

        const orders = await Order.find({
            user: req.user.id
        }).populate("items.product");

        res.json(orders);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};