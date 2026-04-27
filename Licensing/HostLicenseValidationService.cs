using System;
using System.Threading.Tasks;

namespace ProjectNavigatorAddin.Licensing
{
    public sealed class HostLicenseValidationService
    {
        private readonly LicenseLocalStore _store;
        private readonly IHostLicenseValidationClient _client;
        private readonly string _hostVersion;

        public HostLicenseValidationService(
            LicenseLocalStore store,
            IHostLicenseValidationClient client,
            string hostVersion = null
        )
        {
            _store = store ?? throw new ArgumentNullException(nameof(store));
            _client = client ?? throw new ArgumentNullException(nameof(client));
            _hostVersion = hostVersion ?? string.Empty;
        }

        public async Task<HostLicenseValidationOutcome> ValidateStoredLicenseAsync()
        {
            HostLicenseState state = _store.EnsureInitialized();
            HostLicenseValidationRequest request = HostLicenseValidationRequest.FromState(state, _hostVersion);

            if (string.IsNullOrWhiteSpace(request.LicenseKey))
            {
                return new HostLicenseValidationOutcome
                {
                    Success = false,
                    RequestSent = false,
                    Error = "No local license key is available.",
                    RuntimeStatus = _store.ReadRuntimeStatus()
                };
            }

            try
            {
                HostLicenseValidationResponse response = await _client.ValidateAsync(request).ConfigureAwait(false);
                _store.ApplyValidationResponse(response);

                return new HostLicenseValidationOutcome
                {
                    Success = response.Valid,
                    RequestSent = true,
                    Error = response.Valid ? string.Empty : response.Message,
                    RuntimeStatus = _store.ReadRuntimeStatus()
                };
            }
            catch (Exception error)
            {
                return new HostLicenseValidationOutcome
                {
                    Success = false,
                    RequestSent = true,
                    Error = error.Message,
                    RuntimeStatus = _store.ReadRuntimeStatus()
                };
            }
        }
    }
}
