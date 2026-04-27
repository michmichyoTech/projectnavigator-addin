using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using MSProject = Microsoft.Office.Interop.MSProject;
using ProjectNavigatorAddin.Licensing;

namespace ProjectNavigatorAddin.UI
{
    public class TaskPaneHostControl : UserControl, IDisposable
    {
        private const string VirtualHostName = "project-navigator.local";
        private const string TaskPaneRelativePath = "index.html";
        private const string PackagedAssetHintPath = "styles.css";
        private const string WebViewUserDataFolderName = "WebView2";
        private const int SilentLicenseRevalidationDays = 7;
        private static readonly JavaScriptSerializer JsonSerializer = new JavaScriptSerializer();
        private static readonly string[] SelectedCoreFields = { "id", "uniqueId", "name", "startDate", "endDate" };
        private static readonly string[] DefaultSelectedTaskPropertyFields =
        {
            "BaselineStart", "BaselineFinish",
            "Flag1", "Flag2", "Flag3", "Flag4", "Flag5", "Flag6", "Flag7", "Flag8", "Flag9", "Flag10",
            "Flag11", "Flag12", "Flag13", "Flag14", "Flag15", "Flag16", "Flag17", "Flag18", "Flag19", "Flag20",
            "Number1", "Number2", "Number3", "Number4", "Number5", "Number6", "Number7", "Number8", "Number9", "Number10",
            "Number11", "Number12", "Number13", "Number14", "Number15", "Number16", "Number17", "Number18", "Number19", "Number20",
            "Text1", "Text2", "Text3", "Text4", "Text5", "Text6", "Text7", "Text8", "Text9", "Text10",
            "Text11", "Text12", "Text13", "Text14", "Text15", "Text16", "Text17", "Text18", "Text19", "Text20",
            "Text21", "Text22", "Text23", "Text24", "Text25", "Text26", "Text27", "Text28", "Text29", "Text30"
        };

        private WebView2 _webView;
        private WebViewBridge _bridge;
        private bool _initialized;
        private string _lastSelectedProjectTaskId = string.Empty;
        private string _lastSelectedProjectTaskUniqueId = string.Empty;

        private sealed class BridgeMessageEnvelope
        {
            public string Type { get; set; }

            public string RequestId { get; set; }

            public string LicenseKey { get; set; }

            public string[] FieldIds { get; set; }

            public string TaskId { get; set; }

            public string UniqueId { get; set; }
        }

        private sealed class ProjectTaskSelection
        {
            public ProjectTaskSelection(string taskId, string uniqueId)
            {
                TaskId = taskId;
                UniqueId = uniqueId;
            }

            public string TaskId { get; }

            public string UniqueId { get; }
        }

        public TaskPaneHostControl()
        {
          InitializeComponents();
        }

        private void InitializeComponents()
        {
            SuspendLayout();

            _webView = new WebView2
            {
                Dock = DockStyle.Fill
            };

            Controls.Add(_webView);
            ResumeLayout(false);
        }

        public async Task InitializeAsync()
        {
            PaneDiagnostics.Log($"TaskPaneHostControl InitializeAsync start initialized={_initialized}");

            try
            {
                if (_initialized)
                {
                    PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync already initialized");
                    return;
                }

                string repositoryRoot = ResolveTaskPaneRepositoryRoot();
                PaneDiagnostics.Log($"TaskPaneHostControl InitializeAsync repositoryRoot={repositoryRoot}");

                string userDataFolder = ResolveWebViewUserDataFolder();
                PaneDiagnostics.Log($"TaskPaneHostControl InitializeAsync userDataFolder={userDataFolder}");

                Directory.CreateDirectory(userDataFolder);
                PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync userDataFolder created");

                PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync CreateEnvironment start");
                var environment = await CoreWebView2Environment.CreateAsync(
                    browserExecutableFolder: null,
                    userDataFolder: userDataFolder
                ).ConfigureAwait(false);
                PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync CreateEnvironment end");

                if (_webView.CoreWebView2 == null)
                {
                    PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync EnsureCoreWebView2 start");
                    await _webView.EnsureCoreWebView2Async(environment).ConfigureAwait(true);
                    PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync EnsureCoreWebView2 end");
                }

                PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync bridge start");
                _bridge = new WebViewBridge(_webView);
                _bridge.MessageReceived += HandleBridgeMessageReceived;

                PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync SetVirtualHostNameToFolderMapping start");
                _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    VirtualHostName,
                    repositoryRoot,
                    CoreWebView2HostResourceAccessKind.Allow
                );

                PaneDiagnostics.Log($"TaskPaneHostControl InitializeAsync Navigate https://{VirtualHostName}/{TaskPaneRelativePath}");
                _webView.CoreWebView2.Navigate($"https://{VirtualHostName}/{TaskPaneRelativePath}");
                _initialized = true;
                PaneDiagnostics.Log("TaskPaneHostControl InitializeAsync end");
            }
            catch (Exception error)
            {
                PaneDiagnostics.Log($"TaskPaneHostControl InitializeAsync catch {error}");
                throw;
            }
        }

        public void NotifyProjectTaskSelection(string taskId, string uniqueId)
        {
            _lastSelectedProjectTaskId = TrimOrEmpty(taskId);
            _lastSelectedProjectTaskUniqueId = TrimOrEmpty(uniqueId);

            if (_lastSelectedProjectTaskId == string.Empty && _lastSelectedProjectTaskUniqueId == string.Empty)
            {
                return;
            }

            _ = SendProjectTaskSelectionAsync(_lastSelectedProjectTaskId, _lastSelectedProjectTaskUniqueId);
        }

        private async Task SendProjectTaskSelectionAsync(string taskId, string uniqueId)
        {
            await (_bridge?.SendMessageAsync(
                new
                {
                    type = "project-navigator-project-task-selected",
                    generatedAt = DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture),
                    taskId = TrimOrEmpty(taskId),
                    uniqueId = TrimOrEmpty(uniqueId)
                }
            ) ?? Task.CompletedTask).ConfigureAwait(true);
        }

        internal static string ResolveTaskPaneRepositoryRoot()
        {
            string packagedAssetRoot = ResolvePackagedAssetRoot();
            if (HasTaskPaneEntryPoint(packagedAssetRoot) && HasPackagedAssetHint(packagedAssetRoot))
            {
                return packagedAssetRoot;
            }

            string configuredSourceRoot = Environment.GetEnvironmentVariable("PROJECT_NAVIGATOR_FRONTEND_ROOT");
            if (TryResolveRepositoryRoot(configuredSourceRoot, out string configuredRepositoryRoot))
            {
                return configuredRepositoryRoot;
            }

            string currentDirectory = AppDomain.CurrentDomain.BaseDirectory ?? Environment.CurrentDirectory;
            DirectoryInfo directory = new DirectoryInfo(currentDirectory);

            while (directory != null)
            {
                if (HasTaskPaneEntryPoint(directory.FullName))
                {
                    return directory.FullName;
                }

                directory = directory.Parent;
            }

            throw new DirectoryNotFoundException(
                "Impossible de localiser les assets de Project Navigator. Verifier la copie de sortie du projet VSTO ou definir PROJECT_NAVIGATOR_FRONTEND_ROOT vers la racine du frontend."
            );
        }

        internal static string ResolveWebViewUserDataFolder()
        {
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (string.IsNullOrWhiteSpace(localAppData))
            {
                localAppData = Path.GetTempPath();
            }

            return Path.Combine(
                localAppData,
                "MassConsultants",
                "ProjectNavigator",
                WebViewUserDataFolderName
            );
        }

        private static string ResolvePackagedAssetRoot()
        {
            string currentDirectory = AppDomain.CurrentDomain.BaseDirectory ?? Environment.CurrentDirectory;
            string packagedWebAppDirectory = Path.Combine(currentDirectory, "WebApp");
            if (HasTaskPaneEntryPoint(packagedWebAppDirectory))
            {
                return packagedWebAppDirectory;
            }

            DirectoryInfo directory = new DirectoryInfo(currentDirectory);

            while (directory != null)
            {
                if (HasTaskPaneEntryPoint(directory.FullName))
                {
                    return directory.FullName;
                }

                string webAppDirectory = Path.Combine(directory.FullName, "WebApp");
                if (HasTaskPaneEntryPoint(webAppDirectory))
                {
                    return webAppDirectory;
                }

                directory = directory.Parent;
            }

            return null;
        }

        private static bool TryResolveRepositoryRoot(string candidatePath, out string repositoryRoot)
        {
            repositoryRoot = null;

            if (string.IsNullOrWhiteSpace(candidatePath))
            {
                return false;
            }

            if (HasTaskPaneEntryPoint(candidatePath))
            {
                repositoryRoot = candidatePath;
                return true;
            }

            string normalizedCandidatePath = candidatePath.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
            return false;
        }

        private static bool HasTaskPaneEntryPoint(string repositoryRoot)
        {
            if (string.IsNullOrWhiteSpace(repositoryRoot))
            {
                return false;
            }

            string entryPoint = Path.Combine(repositoryRoot, TaskPaneRelativePath);
            return File.Exists(entryPoint);
        }

        private static bool HasPackagedAssetHint(string repositoryRoot)
        {
            if (string.IsNullOrWhiteSpace(repositoryRoot))
            {
                return false;
            }

            string assetHint = Path.Combine(repositoryRoot, PackagedAssetHintPath);
            return File.Exists(assetHint);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_bridge != null)
                {
                    _bridge.MessageReceived -= HandleBridgeMessageReceived;
                }

                _bridge?.Dispose();
                _bridge = null;
                _webView?.Dispose();
                _webView = null;
            }

            base.Dispose(disposing);
        }

        private void HandleBridgeMessageReceived(object sender, string json)
        {
            BridgeMessageEnvelope bridgeMessage = TryDeserializeBridgeMessage(json);
            string messageType = bridgeMessage?.Type ?? string.Empty;

            if (string.Equals(messageType, "tilos-host-request-runtime-status", StringComparison.OrdinalIgnoreCase))
            {
                _ = SendRuntimeStatusAsync(bridgeMessage.RequestId);
                return;
            }

            if (string.Equals(messageType, "tilos-host-request-license-status", StringComparison.OrdinalIgnoreCase))
            {
                _ = SendLicenseStatusAsync(bridgeMessage.RequestId);
                return;
            }

            if (string.Equals(messageType, "tilos-host-request-project-context", StringComparison.OrdinalIgnoreCase))
            {
                _ = SendProjectContextAsync(bridgeMessage.RequestId);
                return;
            }

            if (string.Equals(messageType, "tilos-host-request-field-catalog", StringComparison.OrdinalIgnoreCase))
            {
                _ = SendProjectFieldCatalogAsync(bridgeMessage.RequestId);
                return;
            }

            if (string.Equals(messageType, "tilos-host-request-project-dataset", StringComparison.OrdinalIgnoreCase))
            {
                _ = SendProjectDatasetAsync(bridgeMessage.RequestId, bridgeMessage.FieldIds);
                return;
            }

            if (string.Equals(messageType, "tilos-host-validate-license", StringComparison.OrdinalIgnoreCase))
            {
                _ = ValidateLicenseAsync(bridgeMessage.RequestId, bridgeMessage.LicenseKey);
                return;
            }

            if (string.Equals(messageType, "project-navigator-select-project-task", StringComparison.OrdinalIgnoreCase))
            {
                SelectProjectTask(bridgeMessage.TaskId, bridgeMessage.UniqueId);
                return;
            }
        }

        private static void SelectProjectTask(string taskId, string uniqueId)
        {
            MSProject.Task task = FindProjectTask(taskId, uniqueId);
            if (task == null)
            {
                PaneDiagnostics.Log($"SelectProjectTask not found taskId={TrimOrEmpty(taskId)} uniqueId={TrimOrEmpty(uniqueId)}");
                return;
            }

            if (TryFindProjectTaskInCurrentView(TrimOrEmpty(task.UniqueID), TrimOrEmpty(task.ID)))
            {
                PaneDiagnostics.Log($"SelectProjectTask found uniqueId={TrimOrEmpty(task.UniqueID)} taskId={TrimOrEmpty(task.ID)}");
                return;
            }

            PaneDiagnostics.Log($"SelectProjectTask not visible uniqueId={TrimOrEmpty(task.UniqueID)} taskId={TrimOrEmpty(task.ID)}");
        }

        private static bool TryFindProjectTaskInCurrentView(string uniqueId, string taskId)
        {
            MSProject.Application application = Globals.ThisAddIn?.Application;
            if (application == null)
            {
                return false;
            }

            if (uniqueId != string.Empty &&
                TryFindProjectTaskField(application, uniqueId, MSProject.PjField.pjTaskUniqueID))
            {
                return true;
            }

            return taskId != string.Empty &&
                   TryFindProjectTaskField(application, taskId, MSProject.PjField.pjTaskID);
        }

        private static bool TryFindProjectTaskField(MSProject.Application application, string value, MSProject.PjField fieldId)
        {
            try
            {
                return application.FindEx(
                    Field: string.Empty,
                    Test: "equals",
                    Value: value,
                    Next: true,
                    MatchCase: false,
                    FieldID: fieldId,
                    TestID: MSProject.PjComparison.pjCompareEquals,
                    SearchAllFields: false
                ) ||
                application.FindEx(
                    Field: string.Empty,
                    Test: "equals",
                    Value: value,
                    Next: false,
                    MatchCase: false,
                    FieldID: fieldId,
                    TestID: MSProject.PjComparison.pjCompareEquals,
                    SearchAllFields: false
                );
            }
            catch (Exception error)
            {
                PaneDiagnostics.Log($"TryFindProjectTaskField failed fieldId={fieldId} value={value} {error}");
                return false;
            }
        }

        private static MSProject.Task FindProjectTask(string taskId, string uniqueId)
        {
            MSProject.Project project = TryGetActiveProject();
            if (project?.Tasks == null)
            {
                return null;
            }

            string normalizedTaskId = TrimOrEmpty(taskId);
            string normalizedUniqueId = TrimOrEmpty(uniqueId);

            foreach (MSProject.Task task in project.Tasks)
            {
                if (task == null)
                {
                    continue;
                }

                if (normalizedTaskId != string.Empty && string.Equals(TrimOrEmpty(task.ID), normalizedTaskId, StringComparison.OrdinalIgnoreCase))
                {
                    return task;
                }

                if (normalizedUniqueId != string.Empty && string.Equals(TrimOrEmpty(task.UniqueID), normalizedUniqueId, StringComparison.OrdinalIgnoreCase))
                {
                    return task;
                }
            }

            return null;
        }

        private async Task SendRuntimeStatusAsync(string requestId)
        {
            HostLicenseRuntimeStatus licenseStatus = await ReadHostLicenseRuntimeStatusAsync().ConfigureAwait(true);

            await (_bridge?.SendMessageAsync(
                new
                {
                    type = "tilos-runtime-status",
                    responseTo = requestId ?? string.Empty,
                    generatedAt = DateTime.UtcNow.ToString("o"),
                    status = new
                    {
                        hostKind = "vsto-webview2-shell",
                        transport = "WebView2 postMessage",
                        runtimeAvailable = true,
                        canGetRuntimeStatus = true,
                        canReadLicenseStatus = true,
                        canValidateLicense = true,
                        license = BuildLicenseStatusPayload(licenseStatus)
                    }
                }
            ) ?? Task.CompletedTask).ConfigureAwait(true);
        }

        private async Task ValidateLicenseAsync(string requestId, string licenseKey)
        {
            HostLicenseValidationOutcome outcome = await ValidateHostLicenseAsync(licenseKey).ConfigureAwait(true);

            await (_bridge?.SendMessageAsync(
                new
                {
                    type = "tilos-license-validation",
                    responseTo = requestId ?? string.Empty,
                    generatedAt = DateTime.UtcNow.ToString("o"),
                    success = outcome.Success,
                    requestSent = outcome.RequestSent,
                    error = outcome.Error ?? string.Empty,
                    license = BuildLicenseStatusPayload(outcome.RuntimeStatus)
                }
            ) ?? Task.CompletedTask).ConfigureAwait(true);
        }

        private async Task SendLicenseStatusAsync(string requestId)
        {
            HostLicenseRuntimeStatus licenseStatus = await ReadHostLicenseRuntimeStatusAsync().ConfigureAwait(true);

            await (_bridge?.SendMessageAsync(
                new
                {
                    type = "tilos-license-status",
                    responseTo = requestId ?? string.Empty,
                    generatedAt = DateTime.UtcNow.ToString("o"),
                    license = BuildLicenseStatusPayload(licenseStatus)
                }
            ) ?? Task.CompletedTask).ConfigureAwait(true);
        }

        private async Task SendProjectContextAsync(string requestId)
        {
            await (_bridge?.SendMessageAsync(
                new
                {
                    type = "tilos-project-context",
                    responseTo = requestId ?? string.Empty,
                    generatedAt = DateTime.UtcNow.ToString("o"),
                    project = BuildProjectContext(),
                    capabilities = new
                    {
                        canReadProjectContext = true,
                        canReadFieldCatalog = true,
                        canReadProjectDataset = true,
                        canWriteSimpleAction = false
                    }
                }
            ) ?? Task.CompletedTask).ConfigureAwait(true);
        }

        private async Task SendProjectFieldCatalogAsync(string requestId)
        {
            await (_bridge?.SendMessageAsync(
                new
                {
                    type = "tilos-project-field-catalog",
                    responseTo = requestId ?? string.Empty,
                    generatedAt = DateTime.UtcNow.ToString("o"),
                    catalog = BuildProjectDataset(metadataOnly: true, requestedFieldIds: null)
                }
            ) ?? Task.CompletedTask).ConfigureAwait(true);
        }

        private async Task SendProjectDatasetAsync(string requestId, string[] requestedFieldIds)
        {
            await (_bridge?.SendMessageAsync(
                new
                {
                    type = "tilos-project-dataset",
                    responseTo = requestId ?? string.Empty,
                    generatedAt = DateTime.UtcNow.ToString("o"),
                    dataset = BuildProjectDataset(metadataOnly: false, requestedFieldIds: requestedFieldIds)
                }
            ) ?? Task.CompletedTask).ConfigureAwait(true);
        }

        private static BridgeMessageEnvelope TryDeserializeBridgeMessage(string json)
        {
            try
            {
                return JsonSerializer.Deserialize<BridgeMessageEnvelope>(json);
            }
            catch
            {
                return null;
            }
        }

        private static HostLicenseRuntimeStatus ReadHostLicenseRuntimeStatus()
        {
#if PROJECT_NAVIGATOR_INTERNAL_PERPETUAL_LICENSE || MCLBS_INTERNAL_PERPETUAL_LICENSE
            if (IsInternalPerpetualAssembly())
            {
                return HostLicenseRuntimeStatus.InternalPerpetual();
            }
#endif
            LicenseLocalStore store = Globals.ThisAddIn?.LicenseLocalStore ?? new LicenseLocalStore();
            return store.ReadRuntimeStatus();
        }

        private static async Task<HostLicenseRuntimeStatus> ReadHostLicenseRuntimeStatusAsync()
        {
            HostLicenseRuntimeStatus localStatus = ReadHostLicenseRuntimeStatus();

            if (ShouldSilentlyRevalidateLicense(localStatus))
            {
                StartSilentLicenseRevalidation();
            }

            return await Task.FromResult(localStatus).ConfigureAwait(true);
        }

        private static void StartSilentLicenseRevalidation()
        {
            Task.Run(async () =>
            {
                try
                {
                    await ValidateHostLicenseAsync().ConfigureAwait(false);
                }
                catch
                {
                }
            });
        }

        private static bool ShouldSilentlyRevalidateLicense(HostLicenseRuntimeStatus status)
        {
            if (status == null || !status.IsValid)
            {
                return false;
            }

            if (string.IsNullOrWhiteSpace(status.LastValidatedAtUtc))
            {
                return true;
            }

            if (!DateTimeOffset.TryParse(status.LastValidatedAtUtc, out DateTimeOffset lastValidatedAtUtc))
            {
                return true;
            }

            return DateTimeOffset.UtcNow - lastValidatedAtUtc.ToUniversalTime()
                >= TimeSpan.FromDays(SilentLicenseRevalidationDays);
        }

        private static Task<HostLicenseValidationOutcome> ValidateHostLicenseAsync(string licenseKey = null)
        {
#if PROJECT_NAVIGATOR_INTERNAL_PERPETUAL_LICENSE || MCLBS_INTERNAL_PERPETUAL_LICENSE
            if (IsInternalPerpetualAssembly())
            {
                return Task.FromResult(new HostLicenseValidationOutcome
                {
                    Success = true,
                    RequestSent = false,
                    Error = string.Empty,
                    RuntimeStatus = HostLicenseRuntimeStatus.InternalPerpetual()
                });
            }
#endif
            LicenseLocalStore store = Globals.ThisAddIn?.LicenseLocalStore ?? new LicenseLocalStore();

            if (!string.IsNullOrWhiteSpace(licenseKey))
            {
                store.SaveLicenseKey(licenseKey);
            }

            var service = new HostLicenseValidationService(
                store,
                new HttpHostLicenseValidationClient(),
                ResolveHostVersion()
            );

            return service.ValidateStoredLicenseAsync();
        }

        private static bool IsInternalPerpetualAssembly()
        {
            string assemblyName = typeof(TaskPaneHostControl).Assembly.GetName().Name ?? string.Empty;
            return assemblyName.EndsWith("Internal", StringComparison.OrdinalIgnoreCase);
        }

        private static object BuildProjectContext()
        {
            MSProject.Project project = TryGetActiveProject();

            return new
            {
                fullName = TrimOrEmpty(project?.FullName),
                name = TrimOrEmpty(project?.Name),
                taskCount = CountTasks(project)
            };
        }

        private static object BuildProjectDataset(bool metadataOnly, string[] requestedFieldIds)
        {
            MSProject.Project project = TryGetActiveProject();
            string[] selectedFieldIds = NormalizeRequestedFieldIds(requestedFieldIds);
            string[] availableFieldIds = BuildAvailableTaskPropertyFieldIds();
            var fieldConstants = BuildFieldConstants(selectedFieldIds);
            var fieldMetadata = BuildFieldMetadata(availableFieldIds);
            var tasks = new List<object>();
            var dependencyLinks = new List<object>();
            ProjectTaskSelection selectedTask = TryGetCurrentSelectedProjectTask();

            if (!metadataOnly && project != null)
            {
                foreach (MSProject.Task task in project.Tasks)
                {
                    if (task == null)
                    {
                        continue;
                    }

                    var mappedFields = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
                    foreach (string fieldId in selectedFieldIds)
                    {
                        object fieldValue = string.Empty;
                        MSProject.PjField? fieldConstant;

                        if (fieldConstants.TryGetValue(fieldId, out fieldConstant) && fieldConstant.HasValue)
                        {
                            try
                            {
                                fieldValue = task.GetField(fieldConstant.Value);
                            }
                            catch
                            {
                                fieldValue = string.Empty;
                            }
                        }

                        mappedFields[fieldId] = ConvertFieldValue(fieldId, fieldValue);
                    }

                    tasks.Add(new
                    {
                        id = TrimOrEmpty(task.ID),
                        uniqueId = TrimOrEmpty(task.UniqueID),
                        wbs = TrimOrEmpty(task.WBS),
                        name = TrimOrEmpty(task.Name),
                        summary = ConvertToBoolean(task.Summary),
                        startDate = FormatDate(task.Start),
                        endDate = FormatDate(task.Finish),
                        mappedFields = mappedFields
                    });
                }

                dependencyLinks.AddRange(BuildDependencyLinks(project));
            }

            return new
            {
                sourceFile = TrimOrEmpty(project?.FullName) != string.Empty ? TrimOrEmpty(project?.FullName) : TrimOrEmpty(project?.Name),
                generatedAt = DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture),
                selectedTaskId = selectedTask?.TaskId ?? string.Empty,
                selectedTaskUniqueId = selectedTask?.UniqueId ?? string.Empty,
                selectedCoreFields = SelectedCoreFields,
                selectedTaskPropertyFields = selectedFieldIds,
                availableTaskPropertyFields = availableFieldIds,
                taskCount = tasks.Count,
                fieldMetadata = fieldMetadata,
                tasks = tasks,
                dependencyLinks = dependencyLinks,
                metadataOnly = metadataOnly
            };
        }

        private static string[] BuildAvailableTaskPropertyFieldIds()
        {
            var fieldIds = new List<string>();
            var seenFieldIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            MSProject.Application application = Globals.ThisAddIn?.Application;

            foreach (MSProject.PjField fieldConstant in Enum.GetValues(typeof(MSProject.PjField)))
            {
                string enumName = Enum.GetName(typeof(MSProject.PjField), fieldConstant) ?? string.Empty;
                if (!enumName.StartsWith("pjTask", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                string fieldName = string.Empty;
                try
                {
                    fieldName = TrimOrEmpty(application?.FieldConstantToFieldName(fieldConstant));
                }
                catch
                {
                }

                if (fieldName == string.Empty || seenFieldIds.Contains(fieldName))
                {
                    continue;
                }

                seenFieldIds.Add(fieldName);
                fieldIds.Add(fieldName);
            }

            foreach (string defaultFieldId in DefaultSelectedTaskPropertyFields)
            {
                string normalizedFieldId = TrimOrEmpty(defaultFieldId);
                if (normalizedFieldId != string.Empty && seenFieldIds.Add(normalizedFieldId))
                {
                    fieldIds.Add(normalizedFieldId);
                }
            }

            fieldIds.Sort(StringComparer.CurrentCultureIgnoreCase);
            return fieldIds.ToArray();
        }

        private static IEnumerable<object> BuildDependencyLinks(MSProject.Project project)
        {
            var dependencyLinks = new List<object>();
            var seenDependencyKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            if (project?.Tasks == null)
            {
                return dependencyLinks;
            }

            foreach (MSProject.Task task in project.Tasks)
            {
                if (task == null)
                {
                    continue;
                }

                MSProject.TaskDependencies taskDependencies;
                try
                {
                    taskDependencies = task.TaskDependencies;
                }
                catch
                {
                    continue;
                }

                if (taskDependencies == null)
                {
                    continue;
                }

                foreach (MSProject.TaskDependency dependency in taskDependencies)
                {
                    if (dependency == null)
                    {
                        continue;
                    }

                    string predecessorId = string.Empty;
                    string successorId = string.Empty;
                    string type = "FS";
                    string lag = string.Empty;
                    string lagFormat = string.Empty;

                    try
                    {
                        predecessorId = TrimOrEmpty(dependency.From?.ID);
                        successorId = TrimOrEmpty(dependency.To?.ID);
                        type = FormatDependencyType(dependency.Type);
                        lag = TrimOrEmpty(dependency.Lag);
                        lagFormat = TrimOrEmpty((int)dependency.LagType);
                    }
                    catch
                    {
                    }

                    if (predecessorId == string.Empty || successorId == string.Empty)
                    {
                        continue;
                    }

                    string dependencyKey = $"{predecessorId}|{successorId}|{type}|{lag}|{lagFormat}";
                    if (!seenDependencyKeys.Add(dependencyKey))
                    {
                        continue;
                    }

                    dependencyLinks.Add(new
                    {
                        predecessorId = predecessorId,
                        successorId = successorId,
                        type = type,
                        lag = lag,
                        lagFormat = lagFormat
                    });
                }
            }

            return dependencyLinks;
        }

        private static MSProject.Project TryGetActiveProject()
        {
            try
            {
                return Globals.ThisAddIn?.Application?.ActiveProject;
            }
            catch
            {
                return null;
            }
        }

        private static ProjectTaskSelection TryGetCurrentSelectedProjectTask()
        {
            MSProject.Task task = TryGetFirstSelectedTask() ?? TryGetActiveCellTask();
            if (task == null)
            {
                return null;
            }

            string taskId = TrimOrEmpty(task.ID);
            string uniqueId = TrimOrEmpty(task.UniqueID);

            if (taskId == string.Empty && uniqueId == string.Empty)
            {
                return null;
            }

            return new ProjectTaskSelection(taskId, uniqueId);
        }

        private static MSProject.Task TryGetFirstSelectedTask()
        {
            try
            {
                MSProject.Tasks tasks = Globals.ThisAddIn?.Application?.ActiveSelection?.Tasks;
                if (tasks == null)
                {
                    return null;
                }

                foreach (MSProject.Task task in tasks)
                {
                    if (task != null && TrimOrEmpty(task.Name) != string.Empty)
                    {
                        return task;
                    }
                }
            }
            catch
            {
            }

            return null;
        }

        private static MSProject.Task TryGetActiveCellTask()
        {
            try
            {
                return Globals.ThisAddIn?.Application?.ActiveCell?.Task;
            }
            catch
            {
                return null;
            }
        }

        private static string FormatDependencyType(MSProject.PjTaskLinkType linkType)
        {
            switch (linkType)
            {
                case MSProject.PjTaskLinkType.pjFinishToFinish:
                    return "FF";
                case MSProject.PjTaskLinkType.pjStartToFinish:
                    return "SF";
                case MSProject.PjTaskLinkType.pjStartToStart:
                    return "SS";
                case MSProject.PjTaskLinkType.pjFinishToStart:
                default:
                    return "FS";
            }
        }

        private static bool ConvertToBoolean(object value)
        {
            if (value is bool boolValue)
            {
                return boolValue;
            }

            string normalizedValue = TrimOrEmpty(value).ToLowerInvariant();
            return normalizedValue == "yes" || normalizedValue == "true" || normalizedValue == "1" || normalizedValue == "oui";
        }

        private static int CountTasks(MSProject.Project project)
        {
            try
            {
                return project?.Tasks?.Count ?? 0;
            }
            catch
            {
                return 0;
            }
        }

        private static string[] NormalizeRequestedFieldIds(string[] requestedFieldIds)
        {
            var selectedFieldIds = new List<string>();
            var seenFieldIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            string[] candidates = requestedFieldIds != null && requestedFieldIds.Length > 0
                ? requestedFieldIds
                : DefaultSelectedTaskPropertyFields;

            foreach (string fieldId in candidates)
            {
                string normalizedFieldId = TrimOrEmpty(fieldId);
                if (normalizedFieldId == string.Empty || seenFieldIds.Contains(normalizedFieldId))
                {
                    continue;
                }

                seenFieldIds.Add(normalizedFieldId);
                selectedFieldIds.Add(normalizedFieldId);
            }

            return selectedFieldIds.ToArray();
        }

        private static Dictionary<string, MSProject.PjField?> BuildFieldConstants(string[] selectedFieldIds)
        {
            var fieldConstants = new Dictionary<string, MSProject.PjField?>(StringComparer.OrdinalIgnoreCase);
            MSProject.Application application = Globals.ThisAddIn?.Application;

            foreach (string fieldId in selectedFieldIds)
            {
                MSProject.PjField? fieldConstant = null;

                try
                {
                    fieldConstant = application?.FieldNameToFieldConstant(fieldId, MSProject.PjFieldType.pjTask);
                }
                catch
                {
                    fieldConstant = TryParseCustomTaskFieldConstant(fieldId);
                }

                fieldConstants[fieldId] = fieldConstant;
            }

            return fieldConstants;
        }

        private static Dictionary<string, object> BuildFieldMetadata(string[] selectedFieldIds)
        {
            var fieldMetadata = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase)
            {
                ["id"] = new { fieldAlias = "ID", fieldType = "text" },
                ["uniqueId"] = new { fieldAlias = "Unique ID", fieldType = "text" },
                ["name"] = new { fieldAlias = "Name", fieldType = "text" },
                ["startDate"] = new { fieldAlias = "Start", fieldType = "date" },
                ["endDate"] = new { fieldAlias = "Finish", fieldType = "date" }
            };

            foreach (string fieldId in selectedFieldIds)
            {
                fieldMetadata[fieldId] = new
                {
                    fieldAlias = ReadCustomFieldAlias(fieldId),
                    fieldType = InferFieldType(fieldId)
                };
            }

            return fieldMetadata;
        }

        private static MSProject.PjField? TryParseCustomTaskFieldConstant(string fieldId)
        {
            string enumName = GetCustomTaskEnumName(fieldId);
            if (enumName == string.Empty)
            {
                return null;
            }

            try
            {
                var customField = (MSProject.PjCustomField)Enum.Parse(typeof(MSProject.PjCustomField), enumName);
                return (MSProject.PjField)(int)customField;
            }
            catch
            {
                return null;
            }
        }

        private static string ReadCustomFieldAlias(string fieldId)
        {
            MSProject.PjCustomField? customFieldConstant = TryParseCustomTaskCustomFieldConstant(fieldId);
            if (!customFieldConstant.HasValue)
            {
                return string.Empty;
            }

            try
            {
                return TrimOrEmpty(Globals.ThisAddIn?.Application?.CustomFieldGetName(customFieldConstant.Value));
            }
            catch
            {
                return string.Empty;
            }
        }

        private static MSProject.PjCustomField? TryParseCustomTaskCustomFieldConstant(string fieldId)
        {
            string enumName = GetCustomTaskEnumName(fieldId);
            if (enumName == string.Empty)
            {
                return null;
            }

            try
            {
                return (MSProject.PjCustomField)Enum.Parse(typeof(MSProject.PjCustomField), enumName);
            }
            catch
            {
                return null;
            }
        }

        private static string GetCustomTaskEnumName(string fieldId)
        {
            Match match = Regex.Match(TrimOrEmpty(fieldId), "^(Text|Number|Flag|Date|Duration|Cost|Start|Finish|OutlineCode)(\\d+)$");
            return match.Success ? $"pjCustomTask{match.Groups[1].Value}{match.Groups[2].Value}" : string.Empty;
        }

        private static object ConvertFieldValue(string fieldId, object value)
        {
            string fieldType = InferFieldType(fieldId);
            string trimmedValue = TrimOrEmpty(value);

            if (fieldType == "flag")
            {
                string normalizedValue = trimmedValue.ToLowerInvariant();
                return normalizedValue == "yes" || normalizedValue == "true" || normalizedValue == "y" ||
                       normalizedValue == "1" || normalizedValue == "oui" || normalizedValue == "x";
            }

            if (fieldType == "number")
            {
                double number;
                if (double.TryParse(
                    trimmedValue.Replace(",", "."),
                    NumberStyles.Any,
                    CultureInfo.InvariantCulture,
                    out number
                ))
                {
                    if (Math.Abs(number - Math.Truncate(number)) < double.Epsilon)
                    {
                        return Convert.ToInt64(number);
                    }

                    return number;
                }
            }

            if (fieldType == "date")
            {
                return FormatDate(value);
            }

            return trimmedValue;
        }

        private static string InferFieldType(string fieldId)
        {
            string normalizedFieldId = TrimOrEmpty(fieldId);
            if (Regex.IsMatch(normalizedFieldId, "^Flag\\d+$", RegexOptions.IgnoreCase))
            {
                return "flag";
            }

            if (Regex.IsMatch(normalizedFieldId, "^(Number|Cost)\\d+$", RegexOptions.IgnoreCase))
            {
                return "number";
            }

            if (Regex.IsMatch(normalizedFieldId, "^(Date|Start|Finish)\\d+$", RegexOptions.IgnoreCase))
            {
                return "date";
            }

            return "text";
        }

        private static string FormatDate(object value)
        {
            if (value is DateTime dateValue)
            {
                return dateValue.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            }

            DateTime parsedDate;
            return DateTime.TryParse(TrimOrEmpty(value), out parsedDate)
                ? parsedDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
                : TrimOrEmpty(value);
        }

        private static string TrimOrEmpty(object value)
        {
            return value == null ? string.Empty : Convert.ToString(value, CultureInfo.InvariantCulture).Trim();
        }

        private static string ResolveHostVersion()
        {
            try
            {
                return Assembly.GetExecutingAssembly().GetName().Version?.ToString() ?? string.Empty;
            }
            catch
            {
                return string.Empty;
            }
        }

        private static object BuildLicenseStatusPayload(HostLicenseRuntimeStatus status)
        {
            return new
            {
                version = status.Version,
                productCode = status.ProductCode,
                planCode = status.PlanCode,
                status = status.Status,
                isValid = status.IsValid,
                isBlocking = status.IsBlocking,
                shouldShowReminder = status.ShouldShowReminder,
                licenseKeyMasked = status.LicenseKeyMasked,
                installationId = status.InstallationId,
                expiresAtUtc = status.ExpiresAtUtc,
                lastValidatedAtUtc = status.LastValidatedAtUtc,
                lastKnownServerTimeUtc = status.LastKnownServerTimeUtc,
                lastValidationMessage = status.LastValidationMessage,
                savedAtUtc = status.SavedAtUtc,
                nowUtc = status.NowUtc,
                requiresNetwork = status.RequiresNetwork,
                source = status.Source
            };
        }
    }
}
