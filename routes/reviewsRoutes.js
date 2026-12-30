const express = require("express");
const router = express.Router();
const Review = require("../models/Review");
const validator = require("validator");
const { cleanComment } = require("../utils/reviewComment");
const { isAuthenticated, isAdmin } = require("../middlewares/authenticate");

router.post("/:reviewId/comments", isAuthenticated, isAdmin, async (req, res, next) => {
    try {
        if (!/^\d+$/.test(req.params.reviewId)) {
            return res.status(400).json({ success: false, message: "Review not found." });
        }

        const review = await Review.findById(req.params.reviewId);
        if (!review) {
            req.flash("error", "That review could not be found.");
            return res.redirect("/products");
        }

        const comment = cleanComment({
            authorName: "Store team",
            body: req.body.body,
        });
        if (comment.errors.length) {
            req.flash("error", comment.errors[0]);
            return res.redirect(`/products/${review.product_slug}#reviews`);
        }

        await Review.addComment(review.id, comment);
        req.flash("success", "Comment posted.");
        res.redirect(`/products/${review.product_slug}#reviews`);
    } catch (error) {
        next(error);
    }
});

router.post("/:productId/create", async (req, res, next) => {
    try {
        const rating = Number(req.body.rating);
        const email = typeof req.body.email === "string" ? req.body.email.trim() : "";
        const reviewTitle = typeof req.body.review_title === "string" ? req.body.review_title.trim() : "";
        const nickname = typeof req.body.nickname === "string" ? req.body.nickname.trim() : "";
        const review = typeof req.body.review === "string" ? req.body.review.trim() : "";

        if (
            !/^\d+$/.test(req.params.productId) ||
            !Number.isInteger(rating) ||
            rating < 1 ||
            rating > 5 ||
            !validator.isEmail(email) ||
            email.length > 255 ||
            reviewTitle.length > 255 ||
            !nickname ||
            nickname.length > 12 ||
            review.length > 1000
        ) {
            return res.status(400).json({ success: false, message: "Please provide a valid rating and complete all review fields." });
        }

        if (!(await Review.productExists(req.params.productId))) {
            return res.status(404).json({ success: false, message: "Product not found." });
        }

        const result = await Review.save(req.params.productId, {
            rating,
            email,
            reviewTitle,
            nickname,
            review
        });

        res.status(result.created ? 201 : 200).json({
            success: true,
            message: result.created ? "Review submitted successfully!" : "Review updated successfully!"
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;