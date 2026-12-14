namespace Dekovino.Ordering.Domain;

/// <summary>Error codes of the Ordering module (returned as <c>errorCode</c>).</summary>
public static class OrderingErrors
{
    public const string Required = "ordering.required_field";
    public const string TooLong = "ordering.field_too_long";
    public const string InvalidQuantity = "ordering.invalid_quantity";
    public const string InvalidAmount = "ordering.invalid_amount";
    public const string DealerRequired = "ordering.dealer_required";
    public const string DealerNotAllowed = "ordering.dealer_not_allowed";
    public const string DealerNotOfClient = "ordering.dealer_not_of_client";
    public const string ProductNotOfClient = "ordering.product_not_of_client";
    public const string StatusBackwards = "ordering.status_backwards";
    public const string QuoteRequired = "ordering.quote_required";
    public const string QuoteLocked = "ordering.quote_locked";
    public const string OrderNotFound = "ordering.order_not_found";
    public const string ClientNotFound = "ordering.client_not_found";
    public const string InvalidPincode = "ordering.invalid_pincode";
    public const string NotConfirmable = "ordering.not_confirmable";
    public const string InvalidDeliveryDays = "ordering.invalid_delivery_days";
    public const string NotYourRoute = "ordering.not_your_route";
    public const string PaymentRequired = "ordering.payment_required";
    public const string StatusNotAllowed = "ordering.status_not_allowed";
    public const string NotAwaitingDealer = "ordering.not_awaiting_dealer";
    public const string NotOutForDelivery = "ordering.not_out_for_delivery";
    public const string BrandNotActive = "ordering.brand_not_active";
    public const string NotPayable = "ordering.not_payable";
    public const string ConfirmationExpired = "ordering.confirmation_expired";
    public const string PromoNotApplicable = "ordering.promo_not_applicable";
    public const string CartLimit = "ordering.cart_limit";
    public const string CartEmpty = "ordering.cart_empty";
    public const string ProductNotAvailable = "ordering.product_not_available";
    public const string NotServiceable = "ordering.not_serviceable";
    public const string ProfileIncomplete = "ordering.profile_incomplete";
    public const string AddressNotFound = "ordering.address_not_found";
    public const string InvalidFinish = "ordering.invalid_finish";
}
