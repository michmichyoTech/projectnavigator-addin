using System;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace ProjectNavigatorAddin.Licensing
{
    public interface IHostLicenseValidationClient
    {
        Task<HostLicenseValidationResponse> ValidateAsync(HostLicenseValidationRequest request);
    }

    public sealed class HttpHostLicenseValidationClient : IHostLicenseValidationClient, IDisposable
    {
        public const string DefaultValidateEndpointUrl = "https://license-registry.yoram-mass.workers.dev/validate";
        private static readonly JavaScriptSerializer JsonSerializer = new JavaScriptSerializer();
        private readonly HttpClient _httpClient;
        private readonly string _validateEndpointUrl;
        private readonly bool _ownsHttpClient;

        public HttpHostLicenseValidationClient(string validateEndpointUrl = null, HttpClient httpClient = null)
        {
            _validateEndpointUrl = string.IsNullOrWhiteSpace(validateEndpointUrl)
                ? ResolveValidateEndpointUrl()
                : validateEndpointUrl.Trim();
            _httpClient = httpClient ?? new HttpClient
            {
                Timeout = TimeSpan.FromSeconds(15)
            };
            _ownsHttpClient = httpClient == null;
        }

        public async Task<HostLicenseValidationResponse> ValidateAsync(HostLicenseValidationRequest request)
        {
            string rawJson = BuildValidationRequestJson(request ?? new HostLicenseValidationRequest());

            using (var content = new StringContent(rawJson, Encoding.UTF8, "application/json"))
            using (HttpResponseMessage response = await _httpClient.PostAsync(_validateEndpointUrl, content).ConfigureAwait(false))
            {
                string responseJson = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                HostLicenseValidationResponse validationResponse = TryDeserializeResponse(responseJson);

                if (!response.IsSuccessStatusCode && validationResponse == null)
                {
                    return new HostLicenseValidationResponse
                    {
                        Valid = false,
                        Status = "network_error",
                        Message = $"License validation failed with HTTP {(int)response.StatusCode}."
                    };
                }

                return HostLicenseValidationResponse.Normalize(validationResponse);
            }
        }

        internal static string BuildValidationRequestJson(HostLicenseValidationRequest request)
        {
            HostLicenseValidationRequest normalizedRequest = request ?? new HostLicenseValidationRequest();

            return JsonSerializer.Serialize(
                new
                {
                    licenseKey = normalizedRequest.LicenseKey ?? string.Empty,
                    installationId = normalizedRequest.InstallationId ?? string.Empty,
                    product = normalizedRequest.Product ?? string.Empty,
                    version = normalizedRequest.Version ?? string.Empty
                }
            );
        }

        public void Dispose()
        {
            if (_ownsHttpClient)
            {
                _httpClient.Dispose();
            }
        }

        private static HostLicenseValidationResponse TryDeserializeResponse(string responseJson)
        {
            try
            {
                return JsonSerializer.Deserialize<HostLicenseValidationResponse>(responseJson);
            }
            catch
            {
                return null;
            }
        }

        private static string ResolveValidateEndpointUrl()
        {
            string configuredEndpoint = Environment.GetEnvironmentVariable("TILOS_LICENSE_VALIDATE_URL");
            return string.IsNullOrWhiteSpace(configuredEndpoint)
                ? DefaultValidateEndpointUrl
                : configuredEndpoint.Trim();
        }
    }
}
