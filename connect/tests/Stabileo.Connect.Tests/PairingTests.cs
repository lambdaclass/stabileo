using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;
using Xunit;

namespace Stabileo.Connect.Tests;

public class PairingTests
{
    [Fact]
    public void Codes_are_six_digits()
    {
        for (var k = 0; k < 200; k++) Assert.Matches("^[0-9]{6}$", Pairing.DrawCode());
    }

    [Fact]
    public void The_right_code_gives_a_token_that_is_known_later_and_stored_only_as_a_hash()
    {
        var store = new MemoryTokenStore();
        var p = new Pairing(store, () => "123456");
        var token = p.Pair("123 456");
        Assert.True(p.Knows(token));
        Assert.False(p.Knows("other"));
        Assert.False(p.Knows(null));
        Assert.True(store.Contains(Pairing.Hash(token)));
        Assert.False(store.Contains(token));
    }

    [Fact]
    public void Five_wrong_codes_stop_pairing_until_a_new_code()
    {
        var p = new Pairing(new MemoryTokenStore(), () => "123456");
        for (var k = 0; k < Pairing.MaxTries; k++) Assert.Equal(ErrorCodes.BadCode, Assert.Throws<ConnectException>(() => p.Pair("000000")).Code);
        Assert.Equal(ErrorCodes.TooManyTries, Assert.Throws<ConnectException>(() => p.Pair("123456")).Code);
        string? shown = null;
        p.CodeChanged += (c) => shown = c;
        p.NewCode();
        Assert.Equal("123456", shown);
        Assert.NotEmpty(p.Pair("123456"));
    }

    [Fact]
    public void A_code_pairs_once_and_a_new_one_is_drawn_and_shown()
    {
        var codes = new Queue<string>(new[] { "111111", "222222" });
        var p = new Pairing(new MemoryTokenStore(), () => codes.Dequeue());
        string? shown = null;
        p.CodeChanged += (c) => shown = c;
        Assert.NotEmpty(p.Pair("111111"));
        Assert.Equal("222222", p.Code);
        Assert.Equal("222222", shown);
        Assert.Equal(ErrorCodes.BadCode, Assert.Throws<ConnectException>(() => p.Pair("111111")).Code);
    }

    [Fact]
    public void Tokens_survive_a_restart_in_the_file_store()
    {
        var path = Path.Combine(Path.GetTempPath(), $"stb-tokens-{Guid.NewGuid():N}.txt");
        try
        {
            var token = new Pairing(new FileTokenStore(path), () => "111111").Pair("111111");
            Assert.True(new Pairing(new FileTokenStore(path)).Knows(token));
        }
        finally { File.Delete(path); }
    }

    [Theory]
    [InlineData("https://stabileo.com", true)]
    [InlineData("https://www.stabileo.com/", true)]
    [InlineData("https://staging.stabileo.com", true)]
    [InlineData("http://localhost:4000", true)]
    [InlineData("http://127.0.0.1:4197", true)]
    [InlineData("http://stabileo.com", false)]
    [InlineData("https://stabileo.com.evil.example", false)]
    [InlineData("https://evil.example", false)]
    [InlineData("http://localhost.evil.example", false)]
    [InlineData("null", false)]
    public void Only_Stabileo_and_local_development_pages_may_connect(string origin, bool allowed)
    {
        Assert.Equal(allowed, new OriginPolicy().Allows(origin));
    }

    [Fact]
    public void Local_development_can_be_turned_off()
    {
        Assert.False(new OriginPolicy(localDev: false).Allows("http://localhost:4000"));
    }
}
