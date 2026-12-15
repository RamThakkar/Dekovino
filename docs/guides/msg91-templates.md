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

Create each as a **Utility** template, language `en`, body only, with `{{1}}`, `{{2}}`, ... in the order shown. Set `Messaging__WhatsApp__Msg91__IntegratedNumber` and `__Namespace`.

| Template name | Sent to | Body (variables in order) |
|---|---|---|
| `client_escalation` | Client | Escalation for {{2}}. {{3}} ({recipient}, {subject}) |
| `dealer_order_follow_up` | Dealer | Hello {{1}}, please act on order {{2}}. {{3}} ({recipient}, {subject}) |
| `customer_follow_up` | Customer | Hello {{1}}, an update on {{2}}. {{3}} ({recipient}, {subject}) |
| `designer_reminder` | Designer | Hello {{1}}, a reminder about {{2}}. {{3}} ({recipient}, {subject}) |
| `dealer_activation_reminder` | Dealer | Hello {{1}}, please activate your Dekovino dealer account. ({recipient}) |
| `dealer_password_changed` | Dealer | Hello {{1}}, your Dekovino password was changed by the platform administrator. ({recipient}) |
| `design_request_assigned` | Designer | Hello {{1}}, {{2}} is assigned to you. ({recipient}, {subject}) |
| `custom_design_ready` | Customer | Hello {{1}}, your custom design {{2}} is ready. ({recipient}, {subject}) |
| `order_confirmed` | Customer | Hello {{1}}, your order {{2}} is confirmed: {{3}} Please complete the payment. ({recipient}, {subject}, {note}) |
| `order_paid_dealer` | Dealer | Hello {{1}}, order {{2}} is paid. Customer details are now in the Dekovino app. ({recipient}, {subject}) |
| `order_request_dealer` | Dealer | Hello {{1}}, a new order {{2}} is waiting. Confirm the quantity and delivery days in the Dekovino app. ({recipient}, {subject}) |
| `direct_order_request` | Client | New direct order {{1}}: {{2}} Confirm it in the Dekovino client portal. ({subject}, {note}) |
| `enquiry_answered` | Customer | Hello {{1}}, your enquiry {{2}} has been answered. Open Enquiries in the Dekovino app to read the reply. ({recipient}, {subject}) |
| `direct_order_paid` | Client | The customer paid order {{1}}. Deliver it and mark it out for delivery in the Dekovino client portal. ({subject}) |
| `order_dispatched` | Customer | Hello {{1}}, your order {{2}} is out for delivery. ({recipient}, {subject}) |
| `order_delivered` | Customer | Hello {{1}}, your order {{2}} has been delivered. Thank you for choosing Dekovino. ({recipient}, {subject}) |
| `payment_received` | Customer | Hello {{1}}, we received your payment for {{2}}: {{3}} ({recipient}, {subject}, {note}) |
| `enquiry_raised` | Client | New customer enquiry {{1}}. Answer it in the Dekovino client portal. ({subject}) |
