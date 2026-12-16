# Task 4: Mela Market, E-Commerce Store

An online store with a product catalog, category filtering, a slide-out shopping cart and a simulated checkout. Prices are in Indian rupees (₹) with GST included.

**Live demo:** https://siva1560.github.io/Datheon_Full_Stack_Web_Development_Internship/task-4-ecommerce-store/

## Features
- Products fetched from **FakeStoreAPI**, merged with **DummyJSON** for 60+ items in 8 categories (if one API is down, the other still loads)
- Category filters, search, price ranges, sorting, "Load more" and a wishlist
- Product cards with ratings, MRP, discount badges and stock warnings
- Cart drawer with a badge counter, quantity +/−, remove, and a saved cart
- Totals: subtotal, promo code (`SAVE10`), delivery (free from ₹999), included GST and total
- Checkout with form validation and an order confirmation (simulated, no payment taken)
- Loading skeletons, error handling and a responsive grid

## Cart functions (`app.js`)
`addToCart()`, `removeFromCart()`, `updateQuantity()` and `calculateTotal()`. Money is kept in integer paise to avoid rounding errors.

## Tech used
HTML5, CSS3 (Grid, Flexbox, `<dialog>`), JavaScript ES6+, Fetch API, async/await, `localStorage`.

## Note
The APIs return US dollar prices, so rupee prices are converted at an adjustable rate (`USD_INR` in `app.js`) for demo purposes.

## Run it
Open `index.html` in a browser (internet connection required).

## Files
```
index.html   layout, header, cart drawer, dialogs, footer
style.css    theme, grid, drawer and dialog styles
app.js       API loading, filters, cart math, checkout
```
