using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Stabileo.Connect.Protocol
{
    public static class Json
    {
        public const int Version = 1;

        public static readonly JsonSerializerOptions Options = new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
            NumberHandling = JsonNumberHandling.AllowNamedFloatingPointLiterals,
        };

        public static string Serialize<T>(T value) => JsonSerializer.Serialize(value, Options);

        public static T Deserialize<T>(string text) => JsonSerializer.Deserialize<T>(text, Options)!;

        public static T Deserialize<T>(JsonElement element) => element.Deserialize<T>(Options)!;

        public static JsonElement ToElement<T>(T value) => JsonSerializer.SerializeToElement(value, Options);
    }
}
