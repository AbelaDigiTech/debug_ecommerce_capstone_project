"use strict";

const User      = require("../models/User");
const bcrypt    = require("bcryptjs");
const jwt       = require("jsonwebtoken");

if (!User)   throw new Error("LOAD ERROR: User model failed in authController.js");
if (!bcrypt) throw new Error("LOAD ERROR: bcryptjs failed in authController.js");
if (!jwt)    throw new Error("LOAD ERROR: jsonwebtoken failed in authController.js");


// GENERATE JWT TOKEN
const generateToken = (user) => {

    return jwt.sign(
        { id: user._id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
    );
};


// REGISTER USER
exports.registerUser = async (req, res) => {

    try {

        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ message: "All fields are required" });
        }

        if (password.length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters"
            });
        }

        const existingUser = await User.findOne({
            email: email.toLowerCase().trim()
        });

        if (existingUser) {
            return res.status(400).json({ message: "User already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            name:     name.trim(),
            email:    email.toLowerCase().trim(),
            password: hashedPassword
        });

        const token = generateToken(user);

        res.status(201).json({
            token,
            user: {
                _id:   user._id,
                name:  user.name,
                email: user.email,
                role:  user.role
            }
        });

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};


// LOGIN USER
exports.loginUser = async (req, res) => {

    try {

        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Email and password required" });
        }

        const user = await User.findOne({
            email: email.toLowerCase().trim()
        });

        if (!user) {
            return res.status(400).json({ message: "Invalid credentials" });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(400).json({ message: "Invalid credentials" });
        }

        const token = generateToken(user);

        res.json({
            token,
            user: {
                _id:   user._id,
                name:  user.name,
                email: user.email,
                role:  user.role
            }
        });

    } catch (error) {

        res.status(500).json({ message: error.message });
    }
};