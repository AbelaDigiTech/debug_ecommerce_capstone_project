"use strict";

const Cart    = require("../models/Cart");
const Product = require("../models/Product");

if (!Cart)    throw new Error("LOAD ERROR: Cart model failed in cartController.js");
if (!Product) throw new Error("LOAD ERROR: Product model failed in cartController.js");


// ADD TO CART
exports.addToCart = async (req, res) => {

    try {

        const { productId, quantity } = req.body;

        if (!productId || !quantity || quantity < 1) {
            return res.status(400).json({
                message: "productId and a quantity of at least 1 are required"
            });
        }

        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        if (product.stockCount <= 0) {
            return res.status(400).json({ message: "Product is out of stock" });
        }

        let cart = await Cart.findOne({ user: req.user.id });

        if (!cart) {
            cart = await Cart.create({ user: req.user.id, items: [] });
        }

        const existingItem = cart.items.find(
            item => item.product.toString() === productId
        );

        if (existingItem) {

            const newQuantity = existingItem.quantity + quantity;

            if (newQuantity > product.stockCount) {
                return res.status(400).json({
                    message: `Only ${product.stockCount} units available. ` +
                             `You already have ${existingItem.quantity} in your cart.`
                });
            }

            existingItem.quantity = newQuantity;

        } else {

            if (quantity > product.stockCount) {
                return res.status(400).json({
                    message: `Insufficient stock. Only ${product.stockCount} units available.`
                });
            }

            cart.items.push({ product: productId, quantity });
        }

        await cart.save();
        await cart.populate("items.product");

        res.json(cart);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// GET CART
exports.getCart = async (req, res) => {

    try {

        const cart = await Cart.findOne({
            user: req.user.id
        }).populate("items.product");

        if (!cart) {
            return res.json({ user: req.user.id, items: [] });
        }

        res.json(cart);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// UPDATE CART ITEM
exports.updateCartItem = async (req, res) => {

    try {

        const { productId, quantity } = req.body;

        if (!productId || quantity == null || quantity < 1) {
            return res.status(400).json({
                message: "productId and a quantity of at least 1 are required"
            });
        }

        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        if (quantity > product.stockCount) {
            return res.status(400).json({
                message: `Insufficient stock. Only ${product.stockCount} units available.`
            });
        }

        const cart = await Cart.findOne({ user: req.user.id });

        if (!cart) {
            return res.status(404).json({ message: "Cart not found" });
        }

        const item = cart.items.find(
            item => item.product.toString() === productId
        );

        if (!item) {
            return res.status(404).json({ message: "Item not found in cart" });
        }

        item.quantity = quantity;

        await cart.save();
        await cart.populate("items.product");

        res.json(cart);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// REMOVE ITEM
exports.removeCartItem = async (req, res) => {

    try {

        const cart = await Cart.findOne({ user: req.user.id });

        if (!cart) {
            return res.status(404).json({ message: "Cart not found" });
        }

        cart.items = cart.items.filter(
            item => item.product.toString() !== req.params.productId
        );

        await cart.save();
        await cart.populate("items.product");

        res.json(cart);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};