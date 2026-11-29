using ClinicSpace.Domain.Users;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace ClinicSpace.Application.Auth;

/// <summary>
/// Password hashing settings. ASP.NET Core Identity's PasswordHasher (v3 format) uses
/// PBKDF2-HMAC-SHA512 with a random 128-bit salt. Its default of 100,000 iterations is below the
/// OWASP Password Storage Cheat Sheet's current figure for PBKDF2-HMAC-SHA512 (220,000), so it is
/// raised here.
///
/// Existing hashes keep working: the iteration count is stored inside each hash, and sign-in
/// re-hashes any older, weaker hash with these settings (SuccessRehashNeeded in AuthService).
/// </summary>
public static class PasswordHashing
{
    /// <summary>OWASP Password Storage Cheat Sheet: PBKDF2-HMAC-SHA512, 220,000 iterations.</summary>
    public const int Iterations = 220_000;

    public static IServiceCollection AddClinicSpacePasswordHashing(this IServiceCollection services)
    {
        services.Configure<PasswordHasherOptions>(options =>
        {
            options.CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3;
            options.IterationCount = Iterations;
        });
        services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        return services;
    }
}
