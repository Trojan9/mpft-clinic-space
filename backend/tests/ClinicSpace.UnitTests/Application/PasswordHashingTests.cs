using System.Buffers.Binary;
using ClinicSpace.Application.Auth;
using ClinicSpace.Domain.Users;
using FluentAssertions;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace ClinicSpace.UnitTests.Application;

public class PasswordHashingTests
{
    private const string Password = "Example-Password-1";

    /// <summary>PRF value for HMAC-SHA512 in the v3 header (KeyDerivationPrf.HMACSHA512).</summary>
    private const uint HmacSha512 = 2;

    private static IPasswordHasher<User> CreateConfiguredHasher()
    {
        var services = new ServiceCollection();
        services.AddClinicSpacePasswordHashing();
        using var provider = services.BuildServiceProvider();
        return provider.GetRequiredService<IPasswordHasher<User>>();
    }

    /// <summary>
    /// Identity v3 hash layout: [0] format marker 0x01, [1..4] PRF, [5..8] iteration count,
    /// [9..12] salt length, then salt and subkey. All integers are big-endian.
    /// </summary>
    private static (byte Format, uint Prf, uint Iterations, uint SaltLength) ReadHeader(string hash)
    {
        var bytes = Convert.FromBase64String(hash);
        return (
            bytes[0],
            BinaryPrimitives.ReadUInt32BigEndian(bytes.AsSpan(1, 4)),
            BinaryPrimitives.ReadUInt32BigEndian(bytes.AsSpan(5, 4)),
            BinaryPrimitives.ReadUInt32BigEndian(bytes.AsSpan(9, 4)));
    }

    [Fact]
    public void Hashes_use_PBKDF2_HMAC_SHA512_with_the_OWASP_iteration_count()
    {
        var hash = CreateConfiguredHasher().HashPassword(new User(), Password);

        var header = ReadHeader(hash);
        header.Format.Should().Be(0x01, "this is the Identity v3 format");
        header.Prf.Should().Be(HmacSha512);
        header.Iterations.Should().Be((uint)PasswordHashing.Iterations);
        header.Iterations.Should().BeGreaterThanOrEqualTo(220_000u, "OWASP's figure for PBKDF2-HMAC-SHA512");
        header.SaltLength.Should().Be(16u, "a random 128-bit salt");
    }

    [Fact]
    public void The_same_password_gets_a_different_hash_each_time()
    {
        var hasher = CreateConfiguredHasher();

        hasher.HashPassword(new User(), Password).Should().NotBe(hasher.HashPassword(new User(), Password));
    }

    [Fact]
    public void A_hash_made_with_the_old_default_still_verifies_and_is_flagged_for_upgrade()
    {
        var oldHasher = new PasswordHasher<User>(Options.Create(new PasswordHasherOptions { IterationCount = 100_000 }));
        var oldHash = oldHasher.HashPassword(new User(), Password);

        var result = CreateConfiguredHasher().VerifyHashedPassword(new User(), oldHash, Password);

        result.Should().Be(PasswordVerificationResult.SuccessRehashNeeded);
    }

    [Fact]
    public void A_wrong_password_fails()
    {
        var hasher = CreateConfiguredHasher();
        var hash = hasher.HashPassword(new User(), Password);

        hasher.VerifyHashedPassword(new User(), hash, "wrong-password").Should().Be(PasswordVerificationResult.Failed);
    }
}
