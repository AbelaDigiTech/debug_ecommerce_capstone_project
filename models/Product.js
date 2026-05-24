const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({

    title: {
        type: String,
        required: true,
        trim: true
    },

    description: {
        type: String,
        required: true,
        trim: true
    },

    price: {
        type: Number,
        required: true,
        min: 0
    },

    category: {
        type: String,
        required: true,
        trim: true
    },

    stockCount: {
        type: Number,
        required: true,
        default: 0,
        min: 0
    },

    availabilityStatus: {
        type: String,
        enum: ["In Stock", "Out of Stock"],
        default: "In Stock"
    }

}, { timestamps: true });


// AUTOMATIC STOCK STATUS UPDATE
productSchema.pre("save", function (next) {

    if (this.stockCount <= 0) {
        this.availabilityStatus = "Out of Stock";
    } else {
        this.availabilityStatus = "In Stock";
    }

    next();
});

module.exports = mongoose.model("Product", productSchema);