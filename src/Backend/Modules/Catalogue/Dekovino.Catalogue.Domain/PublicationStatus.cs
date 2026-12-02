namespace Dekovino.Catalogue.Domain;

/// <summary>Draft content is visible to administrators only; Published is shown to customers.</summary>
public enum PublicationStatus
{
    Draft = 0,
    Published = 1,
}
