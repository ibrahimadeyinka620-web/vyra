# VYRA — AI Personal Stylist

**Wear Your Expression.**

VYRA is an AI-powered personal styling companion that helps people rediscover the possibilities in their existing wardrobe. Instead of wondering what to wear or repeatedly choosing the same outfits, users can organize their clothes, explore personalized outfit recommendations, and preview selected garments through AI-powered virtual try-on.

**Live Demo:** [https://vyrastylist.ai.studio](https://vyrastylist.ai.studio)

## The Problem

Many people own plenty of clothes but still struggle to decide what to wear. Choosing outfits for different occasions can be time-consuming, and great combinations often go undiscovered because people do not know how to style the pieces they already own.

VYRA addresses this by turning a personal wardrobe into a more useful, interactive styling experience.

## Our Solution

VYRA brings wardrobe organization, AI-assisted styling, and virtual try-on into one experience. It helps users make better use of their existing clothes, explore new combinations, and make more confident styling decisions.

## Key Features

- **Digital Wardrobe:** Add and organize clothing items in a personalized digital collection.
- **Wardrobe Review:** Review clothing entries and confirm pieces before using them for outfit recommendations.
- **AI Outfit Recommendations:** Get outfit suggestions based on selected occasions, style preferences, and confirmed wardrobe items.
- **Occasion-Based Styling:** Explore looks for different activities, events, and everyday situations.
- **AI Virtual Try-On:** Preview how a selected garment may look on a person using a person photo and the garment image, powered by Clothsy AI.
- **Refine Your Looks:** Explore and adjust outfit choices to better match your preferences.
- **Saved Looks:** Save favorite combinations and revisit them later.
- **Accessible Demo:** The current demo does not require account registration, making it easier for users and hackathon judges to explore the product.

## How It Works

1. **Build your wardrobe:** Add clothing items to your digital collection.
2. **Review your pieces:** Confirm the garments you want VYRA to use.
3. **Choose an occasion:** Select where or why you need an outfit.
4. **Set your preferences:** Provide styling preferences to guide recommendations.
5. **Discover outfits:** Explore AI-assisted combinations based on your wardrobe.
6. **Try on a look:** Provide the required person photo and garment image to use the virtual try-on feature.
7. **Save your favorites:** Keep looks you would like to wear again.

## Technology

VYRA combines modern web technologies with AI services:

- **Frontend:** React, TypeScript, and Vite.
- **Backend:** Node.js and Express.
- **AI Styling:** Google Gemini.
- **Virtual Try-On:** Clothsy AI integration.
- **Workspace Persistence:** Browser local storage.

## Try the Demo

Visit [https://vyrastylist.ai.studio](https://vyrastylist.ai.studio) to explore VYRA.

The demo includes a sample wardrobe to help users understand the experience without having to build a collection from scratch. You can also explore the product without creating an account.

For virtual try-on, the feature requires both a suitable person photo and the image of the garment being tried on. Live generation availability depends on the required backend configuration and service credits.

## Current Demo Notes

- The application is designed for easy, account-free demonstration.
- Workspace data is stored in the browser's local storage. It is therefore browser- and device-specific rather than synchronized across accounts.
- AI-generated recommendations are styling suggestions, not guarantees of a particular appearance.
- Virtual try-on depends on the availability and configuration of the external AI service.

## Security

Required AI service credentials should be configured on the backend and kept out of frontend code and public repositories. Never commit API keys, passwords, or private environment files.

## Vision

We believe your wardrobe should be a source of possibilities, not daily frustration.

VYRA aims to make personal styling more accessible by helping people understand what they own, discover new ways to combine it, and express themselves with confidence.

**VYRA — Wear Your Expression.**
