using System;

namespace ProjectNavigatorAddin.Licensing
{
    public sealed class HostLicenseState
    {
        public int Version { get; set; } = 1;

        public string ProductCode { get; set; } = LicenseProductIdentity.ProductCode;

        public string PlanCode { get; set; } = string.Empty;

        public string Status { get; set; } = "missing";

        public string LicenseKey { get; set; } = string.Empty;

        public string LicenseKeyMasked { get; set; } = string.Empty;

        public string InstallationId { get; set; } = string.Empty;

        public string ExpiresAtUtc { get; set; } = string.Empty;

        public string LastValidatedAtUtc { get; set; } = string.Empty;

        public string LastKnownServerTimeUtc { get; set; } = string.Empty;

        public string LastValidationMessage { get; set; } = string.Empty;

        public string SavedAtUtc { get; set; } = string.Empty;
    }
}
