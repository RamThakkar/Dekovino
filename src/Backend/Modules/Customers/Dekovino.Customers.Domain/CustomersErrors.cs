namespace Dekovino.Customers.Domain;

/// <summary>Error codes of the Customers module (the <c>errorCode</c> of a problem response).</summary>
public static class CustomersErrors
{
    public const string Required = "customers.required";
    public const string TooLong = "customers.too_long";
    public const string InvalidMobile = "customers.invalid_mobile";
    public const string InvalidPincode = "customers.invalid_pincode";
    public const string AddressLimit = "customers.address_limit";
    public const string AddressExists = "customers.address_exists";
    public const string AddressNotFound = "customers.address_not_found";
    public const string WishlistLimit = "customers.wishlist_limit";
    public const string ProductNotAvailable = "customers.product_not_available";
    public const string NotACustomer = "customers.not_a_customer";
    public const string CodeInvalid = "customers.code_invalid";
    public const string CodeExpired = "customers.code_expired";
    public const string CodeLocked = "customers.code_locked";
    public const string CodeTooSoon = "customers.code_too_soon";
    public const string CodeLimit = "customers.code_limit";
    public const string CodeNotSent = "customers.code_not_sent";
    public const string TermsRequired = "customers.terms_required";
    public const string NotRegistered = "customers.not_registered";
}
