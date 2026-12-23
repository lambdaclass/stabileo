using System;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Events;
using Autodesk.Revit.UI;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Revit
{
    public sealed class App : IExternalApplication
    {
        internal static App? Current { get; private set; }
        internal ApiQueue Queue { get; } = new ApiQueue();
        internal RevitSource? Source { get; private set; }
        internal string Version { get; private set; } = "";
        private ProviderClient? _client;
        private CancellationTokenSource? _stop;

        public Result OnStartup(UIControlledApplication app)
        {
            Current = this;
            Version = app.ControlledApplication.VersionNumber;
            Queue.Attach();
            Source = new RevitSource(Queue, Version);
            const string tab = "Stabileo";
            try { app.CreateRibbonTab(tab); } catch (Autodesk.Revit.Exceptions.ArgumentException) { }
            var panel = app.CreateRibbonPanel(tab, "Stabileo Connect");
            var dll = Assembly.GetExecutingAssembly().Location;
            panel.AddItem(new PushButtonData("stabileo-export", "Export to\nStabileo", dll, typeof(ExportCommand).FullName)
            {
                ToolTip = "Saves the analytical model as a file Stabileo opens (Project > Import > Revit), for when Stabileo Connect is not installed.",
            });
            panel.AddItem(new PushButtonData("stabileo-selftest", "Self-test", dll, typeof(SelfTestCommand).FullName)
            {
                ToolTip = "Checks, in a temporary project, that this Revit reads as Stabileo expects (axes, releases, supports, load units) and saves a report in Documents\\Stabileo.",
            });
            panel.AddItem(new PushButtonData("stabileo-status", "Connect\nstatus", dll, typeof(StatusCommand).FullName)
            {
                ToolTip = "Whether this Revit is linked to Stabileo Connect, and how to link it.",
            });
            app.ControlledApplication.DocumentOpened += Changed;
            app.ControlledApplication.DocumentClosed += Changed;
            app.ControlledApplication.DocumentCreated += Changed;
            app.ControlledApplication.DocumentSaved += Changed;
            app.ControlledApplication.DocumentSavedAs += Changed;
            _stop = new CancellationTokenSource();
            _client = new ProviderClient(Programs.Revit, Version, Source);
            _client.ConnectedChanged += (on) => { if (on) Refresh(); };
            var token = _stop.Token;
            Task.Run(() => _client.RunAsync(token), token);
            return Result.Succeeded;
        }

        internal bool Connected => _client?.Connected ?? false;

        private void Changed(object? sender, EventArgs e) => Refresh();

        private void Refresh()
        {
            Queue.Run((app) => { Source!.Refresh(app); return true; }).ContinueWith((_) => _client?.PublishSessions(), TaskScheduler.Default);
        }

        public Result OnShutdown(UIControlledApplication app)
        {
            _stop?.Cancel();
            _client?.Dispose();
            return Result.Succeeded;
        }
    }

    [Transaction(TransactionMode.ReadOnly)]
    public sealed class ExportCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            var doc = data.Application.ActiveUIDocument?.Document;
            if (doc == null) return Result.Cancelled;
            var dialog = new FileSaveDialog("Stabileo (*.json)|*.json") { InitialFileName = $"{Path.GetFileNameWithoutExtension(doc.Title)}.stabileo-revit.json", Title = "Export to Stabileo" };
            if (dialog.Show() != ItemSelectionDialogResult.Confirmed) return Result.Cancelled;
            var path = ModelPathUtils.ConvertModelPathToUserVisiblePath(dialog.GetSelectedModelPath());
            var snap = Extractor.Extract(doc, App.Current?.Version ?? data.Application.Application.VersionNumber);
            File.WriteAllText(path, Json.Serialize(snap));
            TaskDialog.Show("Stabileo", $"Saved {snap.Members.Count} members, {snap.Supports.Count} supports and {snap.Loads.Count} loads.\n\nOpen it in Stabileo: Project > Import > Revit.\n\n{path}");
            return Result.Succeeded;
        }
    }

    [Transaction(TransactionMode.ReadOnly)]
    public sealed class StatusCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            var on = App.Current?.Connected ?? false;
            TaskDialog.Show("Stabileo Connect", on
                ? "This Revit is linked to Stabileo Connect. In Stabileo, open Project > Connect to programs: the open models appear there."
                : "Stabileo Connect is not running. Open it on this computer and this Revit links to it by itself within a few seconds. Without it, use Export to Stabileo.");
            return Result.Succeeded;
        }
    }
}
