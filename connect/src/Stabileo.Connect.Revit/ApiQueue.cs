using System;
using System.Collections.Concurrent;
using System.Threading.Tasks;
using Autodesk.Revit.UI;

namespace Stabileo.Connect.Revit
{
    internal sealed class ApiQueue : IExternalEventHandler
    {
        private readonly ConcurrentQueue<Action<UIApplication>> _work = new ConcurrentQueue<Action<UIApplication>>();
        private ExternalEvent? _event;

        public void Attach() { _event = ExternalEvent.Create(this); }

        public Task<T> Run<T>(Func<UIApplication, T> work)
        {
            var tcs = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
            _work.Enqueue((app) =>
            {
                try { tcs.TrySetResult(work(app)); }
                catch (Exception e) { tcs.TrySetException(e); }
            });
            _event?.Raise();
            return tcs.Task;
        }

        public void Execute(UIApplication app)
        {
            while (_work.TryDequeue(out var job)) job(app);
        }

        public string GetName() => "Stabileo Connect";
    }
}
