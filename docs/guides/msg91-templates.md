# MSG91 templates to register (SMS and WhatsApp)

Generated from `Notifications:RequestKinds` in `appsettings.json`. Register each template with the **exact name** below; keep the variables in the order shown.

## SMS (DLT, MSG91 Flow)

In MSG91, create one **Flow** per row (text must match the DLT-registered text; name the variables `var1`, `var2`, ...). Then give the app each flow's id as `Messaging__Sms__Msg91__Flows__<template_name>` (on AWS the `app_settings` in the tfvars). The sign-in code uses the flow in `Messaging__Sms__Msg91__FlowId` / `Customers__Otp__SmsTemplate`.

| Template name | Sent to | Variables (in order) | Text |
|---|---|---|---|
| `dealer_activation_reminder` | Dealer | var1 = {recipient} | Hello ##var1##, please activate your Dekovino dealer account. |
| `dealer_password_changed` | Dealer | var1 = {recipient} | Hello ##var1##, your Dekovino password was changed by the platform administrator. |
| `order_confirmed` | Customer | var1 = {subject}, var2 = {note} | Dekovino: order ##var1## confirmed. ##var2## Please complete the payment. |
| `order_dispatched` | Customer | var1 = {subject} | Dekovino: your order ##var1## is out for delivery. |
| `order_delivered` | Customer | var1 = {subject} | Dekovino: your order ##var1## has been delivered. Thank you. |
| `payment_received` | Customer | var1 = {subject}, var2 = {note} | Dekovino: we received your payment for ##var1##: ##var2## |

Variable meanings: `{recipient}` = the person's name, `{subject}` = the order/request code and name (e.g. `ORD-00038 Blue mineral`), `{note}` = the short detail text (e.g. `1 sheets, delivery in 3 days.`).

## WhatsApp (Meta-approved templates in MSG91)

Create each as a **Utility** template, language `en`, body only, with exactly as many variables `{{1}}`, `{{2}}`, ... as listed (the app fills them in this order). The wording below is the suggested text; the client may adjust the wording but not the number or order of variables. Set `Messaging__WhatsApp__Msg91__IntegratedNumber` and `__Namespace`.

| Template name | Sent to | Variables (in order) | Suggested text |
|---|---|---|---|
| `client_escalation` | Client | {{1}} = {recipient}, {{2}} = {subject} | Escalation for {{2}}. |
| `dealer_order_follow_up` | Dealer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, please act on order {{2}}. |
| `customer_follow_up` | Customer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, an update on {{2}}. |
| `designer_reminder` | Designer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, a reminder about {{2}}. |
| `dealer_activation_reminder` | Dealer | {{1}} = {recipient} | Hello {{1}}, please activate your Dekovino dealer account. |
| `dealer_password_changed` | Dealer | {{1}} = {recipient} | Hello {{1}}, your Dekovino password was changed by the platform administrator. |
| `design_request_assigned` | Designer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, {{2}} is assigned to you. |
| `custom_design_ready` | Customer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, your custom design {{2}} is ready. |
| `order_confirmed` | Customer | {{1}} = {recipient}, {{2}} = {subject}, {{3}} = {note} | Hello {{1}}, your order {{2}} is confirmed: {{3}} Please complete the payment. |
| `order_paid_dealer` | Dealer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, order {{2}} is paid. Customer details are now in the Dekovino app. |
| `order_request_dealer` | Dealer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, a new order {{2}} is waiting. Confirm the quantity and delivery days in the Dekovino app. |
| `direct_order_request` | Client | {{1}} = {subject}, {{2}} = {note} | New direct order {{1}}: {{2}} Confirm it in the Dekovino client portal. |
| `enquiry_answered` | Customer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, your enquiry {{2}} has been answered. Open Enquiries in the Dekovino app to read the reply. |
| `direct_order_paid` | Client | {{1}} = {subject} | The customer paid order {{1}}. Deliver it and mark it out for delivery in the Dekovino client portal. |
| `order_dispatched` | Customer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, your order {{2}} is out for delivery. |
| `order_delivered` | Customer | {{1}} = {recipient}, {{2}} = {subject} | Hello {{1}}, your order {{2}} has been delivered. Thank you for choosing Dekovino. |
| `payment_received` | Customer | {{1}} = {recipient}, {{2}} = {subject}, {{3}} = {note} | Hello {{1}}, we received your payment for {{2}}: {{3}} |
| `enquiry_raised` | Client | {{1}} = {subject} | New customer enquiry {{1}}. Answer it in the Dekovino client portal. |
