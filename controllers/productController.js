"use strict";

const Product = require("../models/Product");

if (!Product) {
    throw new Error("LOAD ERROR: Product model failed to load in productController.js");
}


// CREATE PRODUCT
exports.createProduct = async (req, res) => {

    try {

        const { title, description, price, category, stockCount } = req.body;

        if (!title || !description || price == null || !category || stockCount == null) {

            return res.status(400).json({
                message: "title, description, price, category and stockCount are all required"
            });
        }

        const product = await Product.create({
            title,
            description,
            price,
            category,
            stockCount
        });

        res.status(201).json(product);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// GET ALL PRODUCTS
exports.getProducts = async (req, res) => {

    try {

        const products = await Product.find();

        res.json(products);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// GET SINGLE PRODUCT
exports.getProduct = async (req, res) => {

    try {

        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        res.json(product);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// UPDATE PRODUCT
exports.updateProduct = async (req, res) => {

    try {

        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        const allowedFields = [
            "title",
            "description",
            "price",
            "category",
            "stockCount"
        ];

        allowedFields.forEach(field => {
            if (req.body[field] != null) {
                product[field] = req.body[field];
            }
        });

        await product.save();

        res.json(product);

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// DELETE PRODUCT
exports.deleteProduct = async (req, res) => {

    try {

        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        await product.deleteOne();

        res.json({ message: "Product deleted" });

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};