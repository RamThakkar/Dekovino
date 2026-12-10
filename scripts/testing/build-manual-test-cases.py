"""Builds docs/testing/Dekovino-manual-test-cases.xlsx: the manual test cases for staging,
one sheet per app, with columns for the tester to fill in (Result, Tested by, Date, Notes).

    python3 scripts/testing/build-manual-test-cases.py

The cases use the staging logins and data in docs/guides/staging-logins.md. Edit the cases
here (not in Excel), then run the script again. No packages needed: the workbook is written
as plain Office Open XML.
"""
import zipfile
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "testing" / "Dekovino-manual-test-cases.xlsx"

ADMIN = "Signed in to /admin/ as the Super Admin"
CLIENT = "Signed in to /client/ as Sample Surface Co. (client@example.invalid)"
ROYAL = "Signed in to /client/ as Royal Laminates (royal-laminates-pvt-ltd@example.invalid)"
DESIGNER = "Signed in to /designer/ as Sample Designer (designer@example.invalid)"
GUEST = "Storefront open as a guest (Continue as Guest)"
CUSTOMER = "Signed in on the storefront with a test mobile and the customer_test_otp code"

# (module, title, pre-conditions, steps, expected result, priority)
SHEETS = {
    "Admin": ("ADM", [
        ("Sign-in", "Sign-in page shows for a signed-out visitor", "Signed out", "1. Open https://staging.dekovino.com/admin/", "The DEKOVINO ADMIN sign-in card shows (Email, Password, Sign in). No admin screen shows.", "High"),
        ("Sign-in", "Wrong password is refused", "Signed out", "1. Enter the admin email\n2. Enter a wrong password\n3. Click Sign in", "\"The email or password is incorrect.\" shows. It doesn't say whether the account exists.", "High"),
        ("Sign-in", "Super Admin signs in", "Signed out", "1. Enter the seed_admin_email and its password\n2. Click Sign in", "The Overview opens. The account menu (top right) shows the admin.", "High"),
        ("Sign-in", "Session survives a reload", ADMIN, "1. Press F5", "Still signed in, on the same screen.", "Medium"),
        ("Sign-in", "Client account can't use the admin app", "Signed out", "1. Sign in with client@example.invalid and the sample password", "Refused: the admin app is for platform staff only.", "High"),
        ("Sign-in", "Sign out", ADMIN, "1. Account menu > Sign out\n2. Press F5", "The sign-in page shows, also after the reload.", "High"),
        ("Account", "Change own password", ADMIN, "1. Account menu > Change password\n2. Enter the current password and a new one (12+ characters, upper and lower case, digit, symbol)\n3. Save\n4. Sign out and sign in with the new password", "The new password works; the old one is refused.", "High"),
        ("Overview", "Overview numbers and links", ADMIN, "1. Open Overview\n2. Click each card's View details", "Each card shows a number; each link opens its screen (orders, enquiries, design requests, dealers).", "Medium"),
        ("Navigation", "Side menu and sub-menus", ADMIN, "1. Click Clients, Platform, Users, Dealers, Buy orders, Payments & subscriptions\n2. Click each tab in the sub-menu", "Each screen opens; the active menu entry and tab are highlighted.", "Medium"),
        ("Navigation", "Back arrow on every screen", ADMIN, "1. Open a record on any screen\n2. Click the back arrow beside the title", "Goes back to the list, then to the dashboard.", "Low"),
        ("Navigation", "Dark mode", ADMIN, "1. Click the moon icon (top bar)\n2. Reload", "Colours switch to dark and stay dark after the reload.", "Low"),
        ("Clients", "Manage clients lists the clients", ADMIN, "1. Clients > Manage clients", "Sample Surface Co., Royal Laminates Pvt. Ltd., Arbor Surfaces, Verde Laminates and Alpha Design are listed.", "High"),
        ("Clients", "Search and status filter", ADMIN, "1. Type 'Royal' in Search clients\n2. Clear it, choose a Status", "Only matching clients show; clearing shows all.", "Medium"),
        ("Clients", "Onboard a client", ADMIN, "1. Clients > Onboard clients\n2. Fill Company name, Login email (one you can read), GST number (valid), contact numbers, Onboard and Access end dates\n3. Enter a first password twice\n4. Save client", "Saved message; the client is in Manage clients; a 'Welcome to Dekovino' email arrives.", "High"),
        ("Clients", "Onboard client validation", ADMIN, "1. Onboard clients\n2. Enter an invalid GST, a short password and mismatched passwords\n3. Save", "Each problem is explained beside its field; nothing is saved.", "High"),
        ("Clients", "Duplicate login email is refused", ADMIN, "1. Onboard a client with client@example.invalid", "Refused: the email is already used.", "Medium"),
        ("Clients", "Edit client details", ADMIN, "1. Manage clients > See more on a client\n2. Edit details, change the sales number\n3. Save", "The change shows in the client's details.", "Medium"),
        ("Clients", "Revoke, restore and renew access", ADMIN, "1. Open the test client\n2. Revoke access, then Restore access\n3. Renew with a new end date", "Status changes each time; the new end date shows.", "High"),
        ("Clients", "Import clients CSV", ADMIN, "1. Onboard clients > Import Clients CSV\n2. Attach a CSV with columns name,email,validTill (2 rows)", "Both clients are created and listed.", "Medium"),
        ("Clients", "Export clients CSV", ADMIN, "1. Manage clients > Export CSV", "A CSV with the listed clients downloads.", "Low"),
        ("Clients", "Client with dealers can't be removed", ADMIN, "1. Open Royal Laminates (has dealers)\n2. Remove record", "Refused: remove or reassign its dealers first.", "Medium"),
        ("Brands", "Brand Management lists brands per client", ADMIN, "1. Clients > Brand Management\n2. Open Sample Surface Co.", "Its brands show (Supplied samples, Bravia, Greenlam, Merino, ...).", "Medium"),
        ("Brands", "Register and activate a brand", ADMIN, "1. Open the test client in Brand Management\n2. Add a brand with a category and a thumbnail\n3. Activate it", "The brand is listed as active with its thumbnail.", "High"),
        ("Enquiries", "Enquiries list and details", ADMIN, "1. Clients > Enquiries\n2. Click a row", "The list is on the left; the details card opens on the right with the customer, product and question.", "High"),
        ("Enquiries", "Platform answers an enquiry", ADMIN, "1. Open an enquiry that awaits the client\n2. Type an answer of 20+ characters\n3. Save answer", "The status becomes Answered; the answer shows in the details.", "High"),
        ("Enquiries", "Close an enquiry", ADMIN, "1. Open an enquiry\n2. Close enquiry", "The status becomes Closed; answering is no longer offered.", "Medium"),
        ("Dashboard access", "Grant a client user a dashboard", ADMIN, "1. Clients > Dashboard access > Add dashboard grant\n2. Choose Verde Laminates, its user, a dashboard and an end date\n3. Save access", "The grant shows in the list with the end date.", "Medium"),
        ("Dashboard access", "Edit and remove a grant", ADMIN, "1. Open a grant > Edit or renew, change the date, save\n2. Remove access > Confirm removal", "The date changes; then the grant is gone.", "Low"),
        ("Products", "Choose a client, then see its products", ADMIN, "1. Platform > Products\n2. Click Sample Surface Co.", "The product list for the client shows, with photos.", "High"),
        ("Products", "Product photos load", ADMIN, "1. Open Sample Surface Co.'s products\n2. Scroll the list", "Every product shows its photo (no broken images).", "High"),
        ("Products", "Add a product", ADMIN, "1. Open the test client's products > Add product\n2. Choose category and brand, enter name, design code, finishes, quantity\n3. Attach an image\n4. Save", "The product is listed with its image.", "High"),
        ("Products", "Duplicate design code is refused", ADMIN, "1. Add a product with a design code already used by the same client", "Refused with 'Design code ... is already used'.", "Medium"),
        ("Products", "Edit and publish a product", ADMIN, "1. Open a draft product > Edit\n2. Set status Published\n3. Save", "It shows as Published and appears on the storefront.", "High"),
        ("Products", "Remove a product", ADMIN, "1. Open a test product > Remove > Confirm", "It is no longer listed and no longer on the storefront.", "Medium"),
        ("Categories", "Add and switch off a category", ADMIN, "1. Platform > Product categories > Add\n2. Save a new category\n3. Switch it off", "It is added, then hidden from the active list and the storefront.", "Medium"),
        ("Pincodes", "Register and switch off a pincode", ADMIN, "1. Platform > Pincodes > Add pincode (6 digits, region)\n2. Save\n3. Switch off", "Registered; then delivery is switched off for it.", "Medium"),
        ("Pincodes", "Duplicate pincode is refused", ADMIN, "1. Add pincode 600001", "Refused: already registered.", "Low"),
        ("Banners", "Banner cards and details", ADMIN, "1. Platform > Banners\n2. Click the banner card", "The card shows the photo; the details show the image beside its text, sequence, destination and expiry.", "Medium"),
        ("Banners", "Add a banner", ADMIN, "1. Add banner\n2. Name, display order, link '#designs', expiry, image\n3. Save banner", "Saved; it shows on the storefront home when Published.", "High"),
        ("Banners", "Outside link is refused", ADMIN, "1. Add banner with link https://google.com", "Refused: use an internal storefront link such as #catalogue.", "Medium"),
        ("E-catalogues", "Upload e-catalogue form", ADMIN, "1. Platform > Upload e-catalogue\n2. Choose client Sample Surface Co.", "The client's PDFs are listed below the form (Bravia Acrylic, the two Acralico collections).", "High"),
        ("E-catalogues", "Upload a PDF", ADMIN, "1. Choose client, category and brand\n2. Attach a PDF under 20 MB\n3. Upload e-catalogue", "Uploaded message; the PDF is listed and opens in the viewer.", "High"),
        ("E-catalogues", "Wrong file or too big is refused", ADMIN, "1. Attach a JPG, then a PDF over 20 MB", "Each is refused with the reason.", "Medium"),
        ("E-catalogues", "Open a PDF", ADMIN, "1. Click a listed catalogue", "The PDF viewer opens with its pages and a Download link.", "Medium"),
        ("Promo codes", "Promo codes list", ADMIN, "1. Platform > Promo codes", "Sample percentage offer, OAK10 and SAMPLE10 are listed with status and expiry.", "Medium"),
        ("Promo codes", "Add a promo code", ADMIN, "1. Add promo code\n2. Choose client > category > brand > product, discount, expiry\n3. Save changes", "Saved and listed.", "High"),
        ("Promo codes", "Percentage over 100 is refused", ADMIN, "1. Add promo code with Percentage 150", "Refused before saving.", "Medium"),
        ("Promo codes", "Edit and remove a promo code", ADMIN, "1. Open a test promo > Edit details, change the discount\n2. Remove promo code", "The change is saved (client can't be changed); then it's removed.", "Low"),
        ("Discounted range", "A range needs its e-catalogue", ADMIN, "1. Platform > Discounted range > Add\n2. Save without an e-catalogue, then with one", "Refused first; saved once the e-catalogue is chosen.", "Medium"),
        ("Custom designs", "Custom designs list and details", ADMIN, "1. Platform > Custom designs\n2. Click See more on a request", "The table is in the list card; the details card below shows the request.", "Medium"),
        ("Custom designs", "Assign a designer", ADMIN, "1. Open a new request\n2. Assign to Sample Designer > Save designer", "'... is assigned to Sample Designer'; the designer sees it in their app.", "High"),
        ("Custom designs", "Remind or cancel", ADMIN, "1. Open an assigned request > Remind designer\n2. Cancel request on a test request", "A reminder is logged; the cancelled request shows Cancelled.", "Low"),
        ("Packages", "Package prices", ADMIN, "1. Platform > Package prices\n2. Click a package", "Room visualization (Rs 499) and Professional custom design (Rs 1,499) show; details open beside the list.", "Medium"),
        ("Packages", "Add, switch off, remove a package", ADMIN, "1. Add package (name, price, days)\n2. Edit details > untick Active > Save\n3. Remove record", "Each step is saved; an inactive package isn't sold on the storefront.", "Medium"),
        ("Users", "Create a user with module access", ADMIN, "1. Users > User Management > Create user\n2. Name, role, Role ID, email, WhatsApp, password\n3. Tick a module's Add (View switches on)\n4. Create user", "Saved; the user can sign in and sees only those modules.", "High"),
        ("Designers", "Add a designer, then revoke", ADMIN, "1. Users > Designer access > Add designer\n2. Name, employee ID, email, work area, password\n3. Save, then Revoke access", "Saved; after revoking, the designer can't sign in.", "High"),
        ("Dealers", "Dealer management per client", ADMIN, "1. Dealers > Dealer management\n2. Click Royal Laminates", "Its 3 dealers are listed.", "Medium"),
        ("Dealers", "Add a dealer", ADMIN, "1. Open the test client's dealers > Add dealer\n2. Name, mobile, brand, service pincodes\n3. Save", "The dealer is listed.", "Medium"),
        ("Orders", "Dealer and Direct tabs", ADMIN, "1. Buy orders > Order console\n2. Click Dealer, then Direct", "Each tab lists only its orders; details open on the right.", "High"),
        ("Orders", "Payment needs a quote first", ADMIN, "1. Open an order without a total\n2. Move to Payment done > Update status", "Refused: 'Set the quoted total before recording payment.'", "High"),
        ("Orders", "Quote, then move forward", ADMIN, "1. Enter a quoted total > Save quote\n2. Move to Payment done with a note > Update status", "Saved; the History shows the move with the note.", "High"),
        ("Orders", "Search and status filter", ADMIN, "1. Type an order code in Search orders\n2. Choose a status", "Only matching orders show.", "Medium"),
        ("Payments", "Payments & subscriptions", ADMIN, "1. Open Payments & subscriptions\n2. Click each tab (Online payments, Tax invoices, Order billing queue)", "The summary strip shows totals; each tab lists its records.", "Medium"),
        ("Payments", "Tax invoices export", ADMIN, "1. Tax invoices tab > choose a month > Export", "A CSV downloads; opening an invoice shows its PDF.", "Low"),
        ("Notifications", "Recent activity", ADMIN, "1. Notifications", "The Recent activity card lists the notices.", "Medium"),
        ("Notifications", "Log a request that sends an email", ADMIN, "1. Notifications > Log a request\n2. Login email request > choose a client with your email > Log and notify\n3. Open the notice", "Deliveries shows the email as Sent; it arrives in the inbox (check spam).", "High"),
        ("Errors", "Unknown address shows the 404 page", "Any", "1. Open https://staging.dekovino.com/admin/#no-such-page", "The approved 404 page shows with a way back.", "Low"),
    ]),
    "Client": ("CLT", [
        ("Sign-in", "Client sign-in page", "Signed out", "1. Open https://staging.dekovino.com/client/", "The approved client sign-in shows (CLIENT label, company email and password).", "High"),
        ("Sign-in", "Company signs in", "Signed out", "1. Sign in with client@example.invalid and the sample password", "Operations overview opens with the company name at the top.", "High"),
        ("Sign-in", "Wrong password is refused", "Signed out", "1. Sign in with a wrong password", "Refused without saying whether the account exists.", "High"),
        ("Sign-in", "Forgot password", "Signed out", "1. Click Forgot password?", "It says to ask the platform administrator.", "Low"),
        ("Sign-in", "Designer account can't use the client app", "Signed out", "1. Sign in with designer@example.invalid", "Refused.", "Medium"),
        ("Overview", "Overview counts and brand scope", CLIENT, "1. Open Operations overview", "The banner shows the records needing action; counts match the menus; Brand scope lists the company's brands.", "High"),
        ("Dealers", "Dealer activation list", ROYAL, "1. Dealer activation\n2. Choose a brand", "The brand's dealers show with their status.", "High"),
        ("Dealers", "Remind a dealer waiting for activation", ROYAL, "1. Open Mahesh Decor Hub (pending)\n2. Send reminder", "The reminder time shows.", "Medium"),
        ("Enquiries", "Customer enquiries list", ROYAL, "1. Customer enquiries", "The 3 enquiries show with their status.", "High"),
        ("Enquiries", "Short answer is refused", ROYAL, "1. Open a New enquiry\n2. Answer 'Yes'\n3. Save answer", "Refused: the answer needs at least 20 characters.", "Medium"),
        ("Enquiries", "Answer an enquiry", ROYAL, "1. Open a New enquiry\n2. Write a full answer\n3. Save answer", "Status becomes Answered; the answer shows.", "High"),
        ("Dealer orders", "Dealer orders monitoring", ROYAL, "1. Dealer orders\n2. Open an order", "The dealer, quantity, amount, delivery address and status show.", "Medium"),
        ("Dealer orders", "Follow up with the dealer", ROYAL, "1. Open an order awaiting the dealer\n2. Send a reminder", "The reminder is recorded.", "Low"),
        ("Direct orders", "Confirm a direct order", ROYAL, "1. Direct orders > open one that needs confirmation\n2. Enter confirmed quantity, delivery days (31), price\n3. Confirm\n4. Change days to 5, confirm", "31 days is refused; 5 days is saved and the status moves on.", "High"),
        ("Direct orders", "Out for delivery and delivered", ROYAL, "1. Open a paid direct order\n2. Mark Out for delivery, then Delivered", "Each status is saved; the customer sees it.", "High"),
        ("Direct orders", "Only the company's own orders", ROYAL, "1. Look through Dealer orders and Direct orders", "No other company's orders appear.", "High"),
        ("Notifications", "Notifications", ROYAL, "1. Bell icon > open a notice", "The notices show; opening one marks it read.", "Low"),
        ("Account", "Request to the platform admin", CLIENT, "1. Account menu > Request a change\n2. Write the request > Send", "Sent message; the admin sees it in Notifications.", "Medium"),
        ("Account", "Change password", CLIENT, "1. Account menu > Change password\n2. Save a new strong password\n3. Sign in again with it", "The new password works.", "Medium"),
        ("Account", "Sign out", CLIENT, "1. Account menu > Sign out\n2. Reload", "The sign-in page shows.", "Medium"),
    ]),
    "Designer": ("DSG", [
        ("Sign-in", "Designer sign-in page", "Signed out", "1. Open https://staging.dekovino.com/designer/", "The approved sign-in shows (DESIGNER WORKSPACE, Sign in to your desk).", "High"),
        ("Sign-in", "Designer signs in", "Signed out", "1. Sign in with designer@example.invalid and the sample password\n2. Click Open designer workspace", "Your design desk opens.", "High"),
        ("Sign-in", "Admin account can't use the designer app", "Signed out", "1. Sign in with the Super Admin", "Refused.", "Medium"),
        ("Work desk", "Work desk counts", DESIGNER, "1. Open Work desk", "Open requests, Ready to return and follow-ups show; Assigned requests lists the 4 requests.", "High"),
        ("Requests", "Request board", DESIGNER, "1. Design requests\n2. Click a request", "The brief, the customer's room photo and the timeline show.", "High"),
        ("Requests", "Start design", DESIGNER, "1. Open an Assigned request\n2. Start design", "Status becomes In progress.", "High"),
        ("Requests", "Return needs the final image", DESIGNER, "1. Open an In progress request\n2. Look at Return to customer\n3. Choose image (JPG/PNG/WebP)", "Return is disabled until the image is attached; then it is enabled.", "High"),
        ("Requests", "Mark hotspots on the room photo", DESIGNER, "1. Open an In progress request\n2. Click 4 points around a wall\n3. Name it, choose a surface type and a suggested design\n4. Save draft", "The area is saved and shown on the photo.", "High"),
        ("Requests", "Publish to customer", DESIGNER, "1. With the image or hotspots done, Return to customer", "The request is Delivered; the customer sees it in My rooms.", "High"),
        ("Requests", "Nudge the customer", DESIGNER, "1. Open a request > Nudge end user", "A reminder is recorded.", "Low"),
        ("Scene library", "Add and publish a room", DESIGNER, "1. Scene library > Add\n2. Photo, name, room type\n3. Mark an area > Publish", "Published; the room shows in the storefront visualizer.", "High"),
        ("Scene library", "Unpublish a room", DESIGNER, "1. Open the test room > Unpublish", "It leaves the storefront visualizer.", "Medium"),
        ("Order watch", "Order watch", DESIGNER, "1. Order watch\n2. Click an order", "All dealer and direct orders show (no tabs); details open beside the list.", "Medium"),
        ("Catalogue", "Products, banners, promotions", DESIGNER, "1. Open Products, Banners, Promotions, Discounted range, Upload e-catalogue", "Each opens like in the admin app (only the areas granted to the designer).", "Medium"),
        ("Partners", "Clients, dealers, enquiries", DESIGNER, "1. Open Onboard clients, Clients, Dealers, Enquiries & access", "Each opens like in the admin app.", "Low"),
        ("Notifications", "Assignment notification", DESIGNER, "1. Admin assigns a request to this designer\n2. Designer: bell icon > open the notice", "The notice opens the request.", "Medium"),
        ("Account", "Sign out", DESIGNER, "1. Account menu > Sign out\n2. Reload", "The sign-in page shows.", "Medium"),
    ]),
    "Storefront": ("CUS", [
        ("Home", "First visit welcome sheet", "New browser window (private)", "1. Open https://staging.dekovino.com", "'Register or continue as guest' opens; Continue as Guest closes it; it doesn't open again in this visit.", "High"),
        ("Home", "Home page", GUEST, "1. Look at the home page", "Banner 'Find the finish that makes the room.' with its controls, search, Explore Products, promotions, the visualizer block, a catalogue.", "High"),
        ("Home", "Set the delivery pincode", GUEST, "1. Click Set pincode\n2. Enter 600042", "'Deliver to 600042' shows in the top bar.", "Medium"),
        ("Browse", "Explore Products", GUEST, "1. Explore Products", "The 10 categories show with photos and brand counts.", "High"),
        ("Browse", "Category > brand > products", GUEST, "1. Laminates > Bravia", "Bravia's products show with photos.", "High"),
        ("Browse", "Search and filters", GUEST, "1. Search 'walnut'\n2. Use the brand, style, finish filters and sort", "Results match; dropdown arrows sit inside each field; Clear filters resets.", "High"),
        ("Browse", "Grid and list view", GUEST, "1. On a product list, click the grid/list button", "The view switches.", "Low"),
        ("Product", "Product detail", GUEST, "1. Open any product", "Photo with zoom, finish, quantity, Add to cart, Ask about this product, specifications, related designs.", "High"),
        ("Product", "Ask about a product", CUSTOMER, "1. Product > Ask about this product\n2. Write a question > Send", "Sent; it shows in My enquiries.", "Medium"),
        ("Catalogues", "E-Catalogues", GUEST, "1. E-Catalogues\n2. Open PDF on Bravia", "The catalogues list; the PDF opens in the viewer and can be downloaded.", "Medium"),
        ("Visualizer", "Room visualizer", GUEST, "1. Visualizer\n2. Choose a room and a surface\n3. Pick a design from the library", "The room photo shows; the chosen design is painted on the surface.", "High"),
        ("Visualizer", "Save a room", CUSTOMER, "1. In the visualizer, Save room", "Saved; it shows in My space > Saved visualizations.", "Medium"),
        ("Sign-in", "Register from Add to cart", GUEST, "1. Product > Add to cart\n2. Fill mobile, pincode, name, accept terms > Register\n3. Enter the code (customer_test_otp)", "Signed in; the design is in the cart.", "High"),
        ("Sign-in", "Wrong code is refused", GUEST, "1. Register with a mobile\n2. Enter a wrong code", "Refused; you can try again.", "Medium"),
        ("Account", "Account menu closes on an outside click", CUSTOMER, "1. Open the account menu (person icon)\n2. Click elsewhere on the page", "The menu closes (also with Escape).", "Medium"),
        ("Account", "My space", CUSTOMER, "1. Account menu > My space", "Saved ideas, Your activity (Orders, Enquiries, Custom designs) and Account & support show.", "Medium"),
        ("Account", "Account details and addresses", CUSTOMER, "1. Account details\n2. Change the name, add an address", "Both are saved.", "Medium"),
        ("Wishlist", "Save to wishlist", CUSTOMER, "1. Click the heart on a product\n2. Open Wishlist", "The design is in the wishlist.", "Medium"),
        ("Cart", "Cart quantity and remove", CUSTOMER, "1. Cart\n2. Change the quantity, remove a line", "The cart updates.", "Medium"),
        ("Checkout", "Place an order", CUSTOMER, "1. Cart > Checkout\n2. Choose or add a delivery address\n3. Place order", "The order shows in Orders as placed (quote pending).", "High"),
        ("Checkout", "Pay a confirmed order", CUSTOMER, "1. After the company confirms the order, open it\n2. Choose the state for the GST invoice\n3. Pay online", "Needs the real Razorpay test keys on staging. The order shows Payment done; the tax invoice opens.", "High"),
        ("Checkout", "Payment can't be made twice", CUSTOMER, "1. On a paid order, try to pay again", "Not offered or refused: the order is already paid.", "Medium"),
        ("Custom design", "Buy a design package", CUSTOMER, "1. Custom designs\n2. Choose a package > pay\n3. Send a room photo", "The request is raised; the admin sees it in Custom designs.", "Medium"),
        ("Custom design", "Designer's room in My rooms", CUSTOMER, "1. After the designer returns the room, open Visualizer > My rooms", "The returned room shows with the designer's pick.", "Medium"),
        ("Enquiries", "My enquiries", CUSTOMER, "1. My enquiries", "Questions and the company's answers show.", "Low"),
        ("Help", "Help and data protection", GUEST, "1. Footer > How it works", "Ordering, Prices, Terms and Your data sections show.", "Low"),
        ("Account", "Sign out goes to the home page", CUSTOMER, "1. Account menu > Sign out", "Back on the home page as a guest.", "High"),
        ("Errors", "Unknown address", "Any", "1. Open https://staging.dekovino.com/#no-such-page", "The approved 404 page shows.", "Low"),
        ("Devices", "Phone layout", "Phone or a narrow browser window", "1. Open the home page, a product and the cart on a phone", "Everything fits the screen; the menu opens from the menu button.", "Medium"),
    ]),
    "Email & alerts": ("EML", [
        ("Email", "Welcome email on onboarding", ADMIN, "1. Onboard a client with your own email", "'Welcome to Dekovino' arrives from no-reply@dekovino.com.", "High"),
        ("Email", "Login email request", ADMIN, "1. Notifications > Log a request > Login email request for that client", "'Your Dekovino sign-in' arrives; the notice's Deliveries say Sent.", "High"),
        ("Email", "Password changed email", "Signed in to /client/ as the client you onboarded", "1. Change the password", "'Your Dekovino password was changed' arrives.", "Medium"),
        ("Email", "Design request assigned email", ADMIN, "1. Add a designer with your own email\n2. Assign them a custom design request", "'New design request: ...' arrives.", "Medium"),
        ("Email", "Failed delivery shows the reason", ADMIN, "1. Open a notice whose email failed", "Deliveries shows Failed with the error and the number of attempts.", "Low"),
        ("Email", "Not in spam", "Emails received above", "1. Check where the emails landed in Gmail and Outlook", "In the inbox (if in spam: set up SPF and DKIM).", "Medium"),
    ]),
}

HEADERS = ["ID", "Module", "Test case", "Pre-conditions", "Steps", "Expected result", "Priority", "Result (Pass / Fail / Blocked)", "Tested by", "Date", "Notes / bug link"]
WIDTHS = [11, 16, 38, 34, 56, 56, 10, 16, 14, 12, 34]


def col(n):
    s = ""
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def cell(ref, value, style):
    return f'<c r="{ref}" t="inlineStr" s="{style}"><is><t xml:space="preserve">{escape(str(value))}</t></is></c>'


def sheet_xml(rows, header_style=1, body_style=2):
    out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
           '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
           '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
           '<cols>' + "".join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(WIDTHS, 1)) + '</cols><sheetData>']
    for r, row in enumerate(rows, 1):
        style = header_style if r == 1 else body_style
        out.append(f'<row r="{r}">' + "".join(cell(f"{col(c)}{r}", v, style) for c, v in enumerate(row, 1)) + "</row>")
    out.append("</sheetData>")
    if len(rows) > 1:
        last = len(rows)
        out.append(f'<autoFilter ref="A1:{col(len(rows[0]))}{last}"/>')
        out.append(f'<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="H2:H{last}"><formula1>"Pass,Fail,Blocked,Not run"</formula1></dataValidation></dataValidations>')
    out.append("</worksheet>")
    return "".join(out)


def guide_xml():
    lines = [
        ("Dekovino manual test cases", 3),
        (f"Built {date.today():%d %b %Y} from scripts/testing/build-manual-test-cases.py", 2),
        ("", 2),
        ("Where: https://staging.dekovino.com (storefront), /admin/, /client/, /designer/", 2),
        ("Logins: docs/guides/staging-logins.md. Every login except the Super Admin uses the sample_data_password.", 2),
        ("Customers: any 10-digit mobile and the customer_test_otp code from TFVARS.", 2),
        ("", 2),
        ("How to use", 3),
        ("1. Work through one sheet at a time, top to bottom (some cases use records made by earlier ones).", 2),
        ("2. Do the Steps, compare with the Expected result, choose Pass, Fail or Blocked in the Result column.", 2),
        ("3. For a Fail: write what happened in Notes, take a screenshot, and send both.", 2),
        ("4. Use your own email for cases that send email, and test records named 'QA ...' so they're easy to find.", 2),
        ("5. Priority High first if time is short.", 2),
        ("", 2),
        ("Counts", 3),
    ] + [(f"{name}: {len(cases)} cases", 2) for name, (_, cases) in SHEETS.items()]
    out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="110" customWidth="1"/></cols><sheetData>']
    for r, (text, style) in enumerate(lines, 1):
        out.append(f'<row r="{r}">{cell(f"A{r}", text, style)}</row>')
    out.append("</sheetData></worksheet>")
    return "".join(out)


STYLES = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
          '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF1B6B4A"/><name val="Calibri"/></font></fonts>'
          '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1B6B4A"/><bgColor indexed="64"/></patternFill></fill></fills>'
          '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD9D4C9"/></left><right style="thin"><color rgb="FFD9D4C9"/></right><top style="thin"><color rgb="FFD9D4C9"/></top><bottom style="thin"><color rgb="FFD9D4C9"/></bottom><diagonal/></border></borders>'
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
          '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
          '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
          '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>')


def main():
    sheets = [("How to use", guide_xml())]
    for name, (prefix, cases) in SHEETS.items():
        rows = [HEADERS] + [[f"{prefix}-{i:03d}", m, t, p, s, e, pr, "", "", "", ""] for i, (m, t, p, s, e, pr) in enumerate(cases, 1)]
        sheets.append((name, sheet_xml(rows)))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
                   '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                   '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
                   + "".join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(1, len(sheets) + 1))
                   + "</Types>")
        z.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
                   + "".join(f'<sheet name="{escape(n)}" sheetId="{i}" r:id="rId{i}"/>' for i, (n, _) in enumerate(sheets, 1))
                   + "</sheets><definedNames>"
                   + "".join(f'<definedName name="_xlnm._FilterDatabase" localSheetId="{i}" hidden="1">\'{escape(n)}\'!$A$1:$K${len(SHEETS[n][1]) + 1}</definedName>'
                             for i, (n, _) in enumerate(sheets) if n in SHEETS)
                   + "</definedNames></workbook>")
        z.writestr("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   + "".join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1, len(sheets) + 1))
                   + f'<Relationship Id="rId{len(sheets) + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
        z.writestr("xl/styles.xml", STYLES)
        for i, (_, xml) in enumerate(sheets, 1):
            z.writestr(f"xl/worksheets/sheet{i}.xml", xml)
    total = sum(len(c) for _, c in SHEETS.values())
    print(f"{OUT.relative_to(ROOT)}: {total} cases in {len(SHEETS)} sheets")


if __name__ == "__main__":
    main()
