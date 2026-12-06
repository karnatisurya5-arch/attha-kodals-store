# Attha Kodals Homemade Foods

A responsive storefront for traditional Andhra pickles, karam podis, sweets and snacks. The project preserves the supplied catalogue, uses locally stored owner-provided product photos, and provides a WhatsApp enquiry cart plus an optional Supabase-backed owner dashboard. Legacy open-license image files and their source details are archived but are not displayed in the current storefront.

## Run the storefront

Open `index.html` directly for a local preview, or publish the complete folder to an HTTPS static host. Keep `assets/`, the HTML, CSS and JavaScript files together. No build step is required.

The site includes:

- Responsive homepage, product search and category filters.
- Product-detail dialog with pack-size and price choices where multiple catalogue variants exist.
- Cart quantity controls and a WhatsApp order enquiry. This does not charge a payment method or create an order record.
- A labelled, enquiry-only Panasa Thonalu listing with its owner-supplied photograph; its price and pack size still need confirmation.
- The 41 current priced catalogue entries and their listed selling prices/MRPs. Ghee Ariselu was removed from the sweets section at the owner's request. The existing 250 g Boneless Chicken Pickle size is shown as provisional and flagged for owner confirmation.
- No invented customer testimonials or claims about delivery fees, delivery availability, ingredients, allergens or shelf life.

The supplied logo master is used unchanged. Cropped catalogue screenshots have been removed. Thirty-seven owner-provided photos (nine pickle photos, 15 sweets photos, six Karam Podi photos and seven Hot Snacks photos) are stored locally. All 41 priced catalogue entries use owner-provided photos, with photos shared across pack-size variants. Panasa Thonalu is an additional enquiry-only item with its owner photo. Image sources and product-by-product status are in [IMAGE-SOURCES.md](./IMAGE-SOURCES.md).

## Secure owner dashboard

The owner console is at `admin.html`. Its product editor, image uploader, visibility/stock controls, featured selection and order-status controls become active only after Supabase is configured. Do not treat the dashboard as production-ready until the following setup and owner access test are complete.

1. Create a Supabase project owned by the business.
2. In the Supabase SQL Editor, run `supabase-schema.sql`, followed by `supabase-seed.sql`.
3. In Supabase Authentication, create the owner's email/password account. Copy that authenticated user's UUID and grant owner access in the SQL Editor:

   ```sql
   insert into public.admin_users (user_id, role)
   values ('OWNER_AUTH_USER_UUID', 'owner');
   ```

4. Put the Supabase project URL and **public anon key** in `config.js`. The anon key is intended for browser use only when row-level security is enabled. Never put a service-role key, database password or other privileged secret in frontend files.
5. Deploy the entire project over HTTPS. Confirm an unauthorised account cannot read inactive products or orders, modify products, upload/delete images or update order statuses. Sign in as the owner and test each dashboard action.

The schema creates a public-read image bucket with authenticated write access restricted to `public.is_store_admin()`. Product edits in the dashboard persist to the shared database and are read by the public catalogue. If the backend is not configured, the storefront continues to use the bundled local catalogue and the admin login remains disabled.

## Orders, payments and delivery

- Checkout currently opens WhatsApp with a product summary and asks the owner to confirm availability, delivery charges and payment options.
- WhatsApp enquiries are **not** saved in the database. The admin order list can display and update records only after a separately secured checkout/Edge Function writes validated orders to `public.orders`.
- There is no payment gateway configured or simulated. Choose and configure a business-owned provider and a server-side payment verification flow before accepting online payments.
- Delivery coverage, rates, carriers, customs and delivery estimates are not promised. Confirm serviceability for Andhra Pradesh, Telangana and international destinations (including the UK and Australia) with the owners before publishing policies.
- Before launch, add business-approved privacy, terms, refund/returns, food, shipping and contact policies.

## Owner verification checklist

- Confirm the owner-supplied photos still match the active products. All 41 priced listings currently use supplied product photos; see [IMAGE-SOURCES.md](./IMAGE-SOURCES.md) for the local image mapping and archived source details.
- Confirm the provisional Boneless Chicken Pickle pack size and every product price/pack size against the current owner catalogue.
- Confirm Panasa Thonalu availability, price and pack size before adding it as a purchasable product.
- Confirm ingredients, allergens, preparation, shelf-life and any regulatory claims before publishing them.
- Obtain real customer reviews before adding testimonials.
- Test mobile layout, search, all filters, product detail/variant selection, bag totals, WhatsApp links, owner login, role restrictions, image upload, catalogue CRUD and order status updates after backend setup.

## Payment and hosting setup still required

No hosting provider, domain, production Supabase project or payment gateway credentials are included. The owner must configure business-owned accounts, HTTPS, environment/secret handling, approved policies, a server-side checkout/order workflow and any payment provider before this becomes a live transactional shop.
