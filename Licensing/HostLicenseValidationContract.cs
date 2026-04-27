namespace ProjectNavigatorAddin.Licensing
{
    public sealed class HostLicenseValidationRequest
    {
        public string LicenseKey { get; set; } = string.Empty;

        public string InstallationId { get; set; } = string.Empty;

        public string Product { get; set; } = LicenseProductIdentity.ProductCode;

        public string Version { get; set; } = string.Empty;

        public static HostLicenseValidationRequest FromState(HostLicenseState state, string version)
        {
            HostLicenseState normalizedState = state ?? new HostLicenseState();

            return new HostLicenseValidationRequest
            {
                LicenseKey = TrimOrDefault(normalizedState.LicenseKey, string.Empty),
                InstallationId = TrimOrDefault(normalizedState.InstallationId, string.Empty),
                Product = TrimOrDefault(normalizedState.ProductCode, LicenseProductIdentity.ProductCode).ToUpperInvariant(),
                Version = TrimOrDefault(version, string.Empty)
            };
        }

        private static string TrimOrDefault(string value, string fallbackValue)
        {
            string trimmedValue = value == null ? string.Empty : value.Trim();
            return string.IsNullOrWhiteSpace(trimmedValue) ? fallbackValue : trimmedValue;
        }
    }

    public sealed class HostLicenseValidationResponse
    {
        public bool Valid { get; set; }

        public string Status { get; set; } = "invalid";

        public string LicenseKeyMasked { get; set; } = string.Empty;

        public string ExpiresAtUtc { get; set; } = string.Empty;

        public string ServerTimeUtc { get; set; } = string.Empty;

        public string Message { get; set; } = string.Empty;

        public static HostLicenseValidationResponse Normalize(HostLicenseValidationResponse response)
        {
            HostLicenseValidationResponse normalizedResponse = response ?? new HostLicenseValidationResponse();

            normalizedResponse.Status = TrimOrDefault(
                normalizedResponse.Status,
                normalizedResponse.Valid ? "valid" : "invalid"
            );
            normalizedResponse.LicenseKeyMasked = TrimOrDefault(normalizedResponse.LicenseKeyMasked, string.Empty);
            normalizedResponse.ExpiresAtUtc = TrimOrDefault(normalizedResponse.ExpiresAtUtc, string.Empty);
            normalizedResponse.ServerTimeUtc = TrimOrDefault(normalizedResponse.ServerTimeUtc, string.Empty);
            normalizedResponse.Message = TrimOrDefault(
                normalizedResponse.Message,
                normalizedResponse.Valid ? "License valid" : "License invalid"
            );

            return normalizedResponse;
        }

        private static string TrimOrDefault(string value, string fallbackValue)
        {
            string trimmedValue = value == null ? string.Empty : value.Trim();
            return string.IsNullOrWhiteSpace(trimmedValue) ? fallbackValue : trimmedValue;
        }
    }

    public sealed class HostLicenseValidationOutcome
    {
        public bool Success { get; set; }

        public bool RequestSent { get; set; }

        public string Error { get; set; } = string.Empty;

        public HostLicenseRuntimeStatus RuntimeStatus { get; set; }
    }
}
