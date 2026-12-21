# Field & Form

A responsive e-commerce storefront built with React, TypeScript, Vite, Express, and MongoDB. It focuses on readable product information and useful shopping interactions.

## Current experience

- Browse MongoDB-backed catalog products by category, text search, and sorting. The API seeds the initial sample catalog when it first connects.
- Open detailed product information with category-specific specifications and stock levels.
- Save wishlist state in browser local storage; cart state is kept locally and synchronized to MongoDB for the current browser cart.
- Change cart quantities, see totals and a free-shipping progress indicator.
- Use the budget guide to filter products by price.
- Submit the newsletter form for a local confirmation message.
- Submit an order to MongoDB with server-side product prices and stock checks. This demo does not process payment.
- Responsive layouts for mobile, tablet, and desktop, with a consistent minimum text size and accessible button labels.

## Run locally

Requires Node.js 20 or later.

```sh
npm install
```

Start the API in one terminal (MongoDB Community Server must be running):

```sh
npm run dev:api
```

Start the storefront in a second terminal:

```sh
npm run dev
```

The API seeds the catalog into the local `field_and_form` database on its first startup. The Vite dev server proxies `/api` requests to `http://localhost:4000`.

To create a production build:

```sh
npm run build
npm run preview
```

## API and current scope

The Express API is in `server/index.js`; Mongoose models cover products, browser cart records, and order snapshots. Product listing/search, cart sync, checkout order creation, stock reservation, and order lookup are available under `/api`. Set `MONGODB_URI`, `PORT`, and `CLIENT_ORIGIN` in a local `.env` file if you need to override defaults; `.env.example` lists the defaults.

This is a student-project MVP, not yet a production commerce system. It does not yet include customer accounts, admin authorization/product-management screens, payment-provider integration, or automated tests. Checkout is clearly identified as payment-free.

Suggested follow-on phases:

1. Add authentication, customer profiles, persistent wishlist, and role-checked admin routes.
2. Add full admin product, inventory, and order management pages.
3. Add address book, coupon validation, and a payment-provider sandbox.
4. Add API and UI tests, then document deployment and operations.

## Product media

Product photography uses Unsplash image URLs. Replace these with owned or licensed assets before a commercial launch. Font styles load from Google Fonts when network access is available, with system fallbacks.
