using System;
using System.Globalization;
using System.Text;

namespace ProjectNavigatorAddin.Licensing
{
    public sealed class HostLicenseRuntimeStatus
    {
        public int Version { get; set; } = 1;

        public string ProductCode { get; set; } = LicenseProductIdentity.ProductCode;

        public string PlanCode { get; set; } = string.Empty;

        public string Status { get; set; } = "missing";

        public bool IsValid { get; set; }

        public bool IsBlocking { get; set; } = true;

        public bool ShouldShowReminder { get; set; }

        public string LicenseKeyMasked { get; set; } = string.Empty;

        public string InstallationId { get; set; } = string.Empty;

        public string ExpiresAtUtc { get; set; } = string.Empty;

        public string LastValidatedAtUtc { get; set; } = string.Empty;

        public string LastKnownServerTimeUtc { get; set; } = string.Empty;

        public string LastValidationMessage { get; set; } = string.Empty;

        public string SavedAtUtc { get; set; } = string.Empty;

        public string NowUtc { get; set; } = string.Empty;

        public bool RequiresNetwork { get; set; }

        public string Source { get; set; } = "local-store";

        public static HostLicenseRuntimeStatus InternalPerpetual(DateTimeOffset? nowUtc = null)
        {
            DateTimeOffset now = (nowUtc ?? DateTimeOffset.UtcNow).ToUniversalTime();
            string timestamp = now.ToString("o", CultureInfo.InvariantCulture);

            return new HostLicenseRuntimeStatus
            {
                Version = 1,
                ProductCode = LicenseProductIdentity.ProductCode,
                PlanCode = "internal-perpetual",
                Status = "valid",
                IsValid = true,
                IsBlocking = false,
                ShouldShowReminder = false,
                LicenseKeyMasked = "INTERNAL-PERPETUAL",
                InstallationId = "internal-perpetual",
                ExpiresAtUtc = string.Empty,
                LastValidatedAtUtc = timestamp,
                LastKnownServerTimeUtc = timestamp,
                LastValidationMessage = "Internal perpetual license",
                SavedAtUtc = timestamp,
                NowUtc = timestamp,
                RequiresNetwork = false,
                Source = "internal-perpetual"
            };
        }

        public static HostLicenseRuntimeStatus FromState(
            HostLicenseState state,
            DateTimeOffset? nowUtc = null,
            int reminderWindowDays = 30
        )
        {
            HostLicenseState normalizedState = state ?? new HostLicenseState();
            DateTimeOffset now = (nowUtc ?? DateTimeOffset.UtcNow).ToUniversalTime();
            DateTimeOffset? expiresAt = TryParseUtc(normalizedState.ExpiresAtUtc);
            bool hasLicenseKey = !string.IsNullOrWhiteSpace(normalizedState.LicenseKey);
            bool hasExpiry = expiresAt.HasValue;
            string storedStatus = TrimOrDefault(normalizedState.Status, "missing");
            string status = IsRemoteBlockingStatus(storedStatus) ? storedStatus : "missing";

            if (!IsRemoteBlockingStatus(storedStatus) && hasLicenseKey && hasExpiry)
            {
                double daysUntilExpiry = (expiresAt.Value - now).TotalDays;

                if (daysUntilExpiry <= 0)
                {
                    status = "expired";
                }
                else if (daysUntilExpiry <= Math.Max(0, reminderWindowDays))
                {
                    status = "expiringSoon";
                }
                else
                {
                    status = "valid";
                }
            }

            return new HostLicenseRuntimeStatus
            {
                Version = 1,
                ProductCode = TrimOrDefault(normalizedState.ProductCode, LicenseProductIdentity.ProductCode).ToUpperInvariant(),
                PlanCode = TrimOrDefault(normalizedState.PlanCode, string.Empty).ToLowerInvariant(),
                Status = status,
                IsValid = status == "valid" || status == "expiringSoon",
                IsBlocking = status == "missing" || status == "expired",
                ShouldShowReminder = status == "expiringSoon",
                LicenseKeyMasked = ResolveMaskedLicenseKey(normalizedState),
                InstallationId = TrimOrDefault(normalizedState.InstallationId, string.Empty),
                ExpiresAtUtc = expiresAt.HasValue
                    ? expiresAt.Value.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture)
                    : string.Empty,
                LastValidatedAtUtc = NormalizeUtcString(normalizedState.LastValidatedAtUtc),
                LastKnownServerTimeUtc = NormalizeUtcString(normalizedState.LastKnownServerTimeUtc),
                LastValidationMessage = TrimOrDefault(normalizedState.LastValidationMessage, string.Empty),
                SavedAtUtc = NormalizeUtcString(normalizedState.SavedAtUtc),
                NowUtc = now.ToString("o", CultureInfo.InvariantCulture),
                RequiresNetwork = false,
                Source = "local-store"
            };
        }

        private static string ResolveMaskedLicenseKey(HostLicenseState state)
        {
            string existingMask = TrimOrDefault(state.LicenseKeyMasked, string.Empty);
            if (!string.IsNullOrWhiteSpace(existingMask))
            {
                return existingMask;
            }

            string licenseKey = TrimOrDefault(state.LicenseKey, string.Empty);
            if (string.IsNullOrWhiteSpace(licenseKey))
            {
                return string.Empty;
            }

            int visibleTailLength = Math.Min(4, licenseKey.Length);
            int prefixLength = Math.Max(licenseKey.Length - visibleTailLength, 0);
            string prefix = licenseKey.Substring(0, prefixLength);
            string visibleTail = licenseKey.Substring(prefixLength);
            var maskedPrefix = new StringBuilder(prefix.Length);

            foreach (char character in prefix)
            {
                maskedPrefix.Append(char.IsLetterOrDigit(character) ? 'X' : character);
            }

            return maskedPrefix + visibleTail;
        }

        private static bool IsRemoteBlockingStatus(string status)
        {
            string normalizedStatus = TrimOrDefault(status, string.Empty).ToLowerInvariant();

            return normalizedStatus == "invalid"
                || normalizedStatus == "invalid_product"
                || normalizedStatus == "assigned_elsewhere"
                || normalizedStatus == "disabled"
                || normalizedStatus == "revoked"
                || normalizedStatus == "server_misconfigured";
        }

        private static string TrimOrDefault(string value, string fallbackValue)
        {
            string trimmedValue = value == null ? string.Empty : value.Trim();
            return string.IsNullOrWhiteSpace(trimmedValue) ? fallbackValue : trimmedValue;
        }

        private static string NormalizeUtcString(string value)
        {
            DateTimeOffset? parsedDate = TryParseUtc(value);
            return parsedDate.HasValue
                ? parsedDate.Value.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture)
                : string.Empty;
        }

        private static DateTimeOffset? TryParseUtc(string value)
        {
            string trimmedValue = value == null ? string.Empty : value.Trim();

            if (string.IsNullOrWhiteSpace(trimmedValue))
            {
                return null;
            }

            return DateTimeOffset.TryParse(
                trimmedValue,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                out DateTimeOffset parsedDate
            )
                ? parsedDate.ToUniversalTime()
                : (DateTimeOffset?)null;
        }
    }
}
