using System;
using System.Globalization;
using System.IO;
using System.Web.Script.Serialization;

namespace ProjectNavigatorAddin.Licensing
{
    public sealed class LicenseLocalStore
    {
        private static readonly JavaScriptSerializer JsonSerializer = new JavaScriptSerializer();
        private readonly string _stateFilePath;

        public LicenseLocalStore(string stateFilePath = null)
        {
            _stateFilePath = string.IsNullOrWhiteSpace(stateFilePath)
                ? BuildDefaultStateFilePath()
                : stateFilePath;
        }

        public string StateFilePath => _stateFilePath;

        public HostLicenseState EnsureInitialized()
        {
            HostLicenseState state = Load();
            Save(state);
            return state;
        }

        public HostLicenseState Load()
        {
            if (!File.Exists(_stateFilePath))
            {
                return Normalize(null);
            }

            try
            {
                string rawJson = File.ReadAllText(_stateFilePath);
                var storedState = JsonSerializer.Deserialize<HostLicenseState>(rawJson);
                return Normalize(storedState);
            }
            catch
            {
                return Normalize(null);
            }
        }

        public HostLicenseState Save(HostLicenseState state)
        {
            HostLicenseState normalizedState = Normalize(state);
            string parentDirectory = Path.GetDirectoryName(_stateFilePath);

            if (!string.IsNullOrWhiteSpace(parentDirectory))
            {
                Directory.CreateDirectory(parentDirectory);
            }

            string rawJson = JsonSerializer.Serialize(normalizedState);
            File.WriteAllText(_stateFilePath, rawJson);

            return normalizedState;
        }

        public string GetOrCreateInstallationId()
        {
            return EnsureInitialized().InstallationId;
        }

        public HostLicenseRuntimeStatus ReadRuntimeStatus()
        {
            HostLicenseState state = EnsureInitialized();
            return HostLicenseRuntimeStatus.FromState(state);
        }

        public HostLicenseState SaveLicenseKey(string licenseKey)
        {
            HostLicenseState state = Load();
            string normalizedLicenseKey = TrimOrDefault(licenseKey, string.Empty);

            state.LicenseKey = normalizedLicenseKey;
            state.LicenseKeyMasked = MaskLicenseKey(normalizedLicenseKey);
            state.Status = string.IsNullOrWhiteSpace(normalizedLicenseKey) ? "missing" : "missing";
            state.ExpiresAtUtc = string.Empty;
            state.LastValidatedAtUtc = string.Empty;
            state.LastKnownServerTimeUtc = string.Empty;
            state.LastValidationMessage = string.Empty;

            return Save(state);
        }

        public HostLicenseState ApplyValidationResponse(HostLicenseValidationResponse response)
        {
            HostLicenseState state = Load();
            HostLicenseValidationResponse normalizedResponse = HostLicenseValidationResponse.Normalize(response);
            string serverTimeUtc = NormalizeUtcString(normalizedResponse.ServerTimeUtc, DateTimeOffset.UtcNow);

            state.Status = normalizedResponse.Status;
            state.LicenseKeyMasked = TrimOrDefault(normalizedResponse.LicenseKeyMasked, state.LicenseKeyMasked);
            state.ExpiresAtUtc = NormalizeUtcString(normalizedResponse.ExpiresAtUtc);
            state.LastKnownServerTimeUtc = serverTimeUtc;
            state.LastValidatedAtUtc = serverTimeUtc;
            state.LastValidationMessage = normalizedResponse.Message;

            return Save(state);
        }

        private static HostLicenseState Normalize(HostLicenseState state)
        {
            var normalizedState = state ?? new HostLicenseState();

            normalizedState.Version = 1;
            normalizedState.ProductCode = NormalizeProductCode(normalizedState.ProductCode);
            normalizedState.PlanCode = NormalizePlanCode(normalizedState.PlanCode);
            normalizedState.Status = TrimOrDefault(normalizedState.Status, "missing");
            normalizedState.LicenseKey = TrimOrDefault(normalizedState.LicenseKey, string.Empty);
            normalizedState.LicenseKeyMasked = TrimOrDefault(normalizedState.LicenseKeyMasked, string.Empty);
            normalizedState.InstallationId = TrimOrDefault(normalizedState.InstallationId, Guid.NewGuid().ToString("D"));
            normalizedState.ExpiresAtUtc = NormalizeUtcString(normalizedState.ExpiresAtUtc);
            normalizedState.LastValidatedAtUtc = NormalizeUtcString(normalizedState.LastValidatedAtUtc);
            normalizedState.LastKnownServerTimeUtc = NormalizeUtcString(normalizedState.LastKnownServerTimeUtc);
            normalizedState.LastValidationMessage = TrimOrDefault(normalizedState.LastValidationMessage, string.Empty);
            normalizedState.SavedAtUtc = NormalizeUtcString(normalizedState.SavedAtUtc, DateTimeOffset.UtcNow);

            return normalizedState;
        }

        private static string BuildDefaultStateFilePath()
        {
            string localApplicationData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.Combine(
                localApplicationData,
                "MassConsultants",
                LicenseProductIdentity.LocalStateFolderName,
                "licensing",
                "license-state.json"
            );
        }

        private static string NormalizeProductCode(string productCode)
        {
            return TrimOrDefault(productCode, LicenseProductIdentity.ProductCode).ToUpperInvariant();
        }

        private static string NormalizePlanCode(string planCode)
        {
            string trimmedPlanCode = TrimOrDefault(planCode, string.Empty).ToLowerInvariant();
            return trimmedPlanCode == "monthly" || trimmedPlanCode == "semiannual" || trimmedPlanCode == "annual"
                ? trimmedPlanCode
                : string.Empty;
        }

        private static string TrimOrDefault(string value, string fallbackValue)
        {
            string trimmedValue = value == null ? string.Empty : value.Trim();
            return string.IsNullOrWhiteSpace(trimmedValue) ? fallbackValue : trimmedValue;
        }

        private static string MaskLicenseKey(string licenseKey)
        {
            string trimmedLicenseKey = TrimOrDefault(licenseKey, string.Empty);

            if (trimmedLicenseKey.Length <= 4)
            {
                return trimmedLicenseKey;
            }

            char[] maskedCharacters = trimmedLicenseKey.ToCharArray();
            int visibleTailStart = trimmedLicenseKey.Length - 4;

            for (int index = 0; index < visibleTailStart; index += 1)
            {
                if (char.IsLetterOrDigit(maskedCharacters[index]))
                {
                    maskedCharacters[index] = 'X';
                }
            }

            return new string(maskedCharacters);
        }

        private static string NormalizeUtcString(string value, DateTimeOffset? fallbackValue = null)
        {
            string trimmedValue = value == null ? string.Empty : value.Trim();

            if (!string.IsNullOrWhiteSpace(trimmedValue))
            {
                if (DateTimeOffset.TryParse(
                    trimmedValue,
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                    out DateTimeOffset parsedDate))
                {
                    return parsedDate.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture);
                }
            }

            return fallbackValue.HasValue
                ? fallbackValue.Value.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture)
                : string.Empty;
        }
    }
}
