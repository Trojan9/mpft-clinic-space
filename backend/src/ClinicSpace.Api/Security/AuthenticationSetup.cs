using System.Globalization;
using System.Security.Claims;
using ClinicSpace.Application.Auth;
using ClinicSpace.Domain.Users;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;

namespace ClinicSpace.Api.Security;

public static class AuthenticationSetup
{
    public const string SessionCookieName = "mcs_session";
    public const string AntiforgeryCookieName = "mcs_antiforgery";

    /// <summary>
    /// Response header giving the time the current session will end (ISO 8601, UTC): the earlier of
    /// the idle timeout and the absolute limit. The web app uses it to warn people before they are
    /// signed out (WCAG 2.2 SC 2.2.1 Timing Adjustable). The cookie itself stays HttpOnly.
    /// </summary>
    public const string SessionExpiresHeader = "X-Session-Expires";

    private const string SessionExpiresItem = "ClinicSpace.SessionExpires";

    /// <summary>
    /// With HTTPS, cookie names get the "__Host-" prefix. Browsers then only accept the cookie if it
    /// is Secure, has Path=/ and no Domain, so a subdomain or a plain-HTTP page can't set or overwrite it
    /// (OWASP Session Management Cheat Sheet). Local HTTP keeps the plain name, which browsers require.
    /// </summary>
    public static string CookieName(string name, bool secure) => secure ? "__Host-" + name : name;

    /// <summary>
    /// Cookie authentication for the same-origin SPA. Chosen over JWTs in browser storage because an
    /// HttpOnly cookie cannot be read by injected script (see ADR 0003). In production this would be
    /// replaced by Microsoft Entra ID (OpenID Connect); the role policies would stay the same.
    /// </summary>
    public static IServiceCollection AddClinicSpaceAuthentication(this IServiceCollection services, SecurityOptions security, AuthOptions auth)
    {
        services
            .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
            .AddCookie(options =>
            {
                options.Cookie.Name = CookieName(SessionCookieName, security.RequireSecureCookies);
                options.Cookie.Path = "/";
                options.Cookie.HttpOnly = true;
                options.Cookie.SameSite = SameSiteMode.Strict;
                options.Cookie.SecurePolicy = security.RequireSecureCookies ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
                options.ExpireTimeSpan = TimeSpan.FromMinutes(auth.SessionIdleTimeoutMinutes);
                options.SlidingExpiration = true;

                // An API returns status codes; it never redirects to a login page.
                options.Events.OnRedirectToLogin = context =>
                {
                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    return Task.CompletedTask;
                };
                options.Events.OnRedirectToAccessDenied = context =>
                {
                    context.Response.StatusCode = StatusCodes.Status403Forbidden;
                    return Task.CompletedTask;
                };

                // Re-check the user on every request, so disabling an account or changing a role
                // takes effect at once, and enforce an absolute session lifetime.
                options.Events.OnValidatePrincipal = async context =>
                {
                    var principal = context.Principal;
                    var clock = context.HttpContext.RequestServices.GetRequiredService<TimeProvider>();
                    var authTimeClaim = principal?.FindFirstValue(ClinicSpaceClaims.AuthTime);
                    var expired = !long.TryParse(authTimeClaim, NumberStyles.Integer, CultureInfo.InvariantCulture, out var authTime)
                        || clock.GetUtcNow() - DateTimeOffset.FromUnixTimeSeconds(authTime) > TimeSpan.FromHours(security.AbsoluteSessionHours);

                    User? user = null;
                    if (!expired && Guid.TryParse(principal?.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
                    {
                        var authService = context.HttpContext.RequestServices.GetRequiredService<AuthService>();
                        user = await authService.FindActiveUserAsync(userId, context.HttpContext.RequestAborted);
                    }

                    if (user is null || user.Role.ToString() != principal?.FindFirstValue(ClaimTypes.Role))
                    {
                        context.HttpContext.Items.Remove(SessionExpiresItem);
                        context.RejectPrincipal();
                        await context.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
                    }
                };

                // Work out when this session ends, so the response can tell the web app (see SessionExpiresHeader).
                // Signing in starts a new idle period.
                options.Events.OnSigningIn = context =>
                {
                    var now = context.HttpContext.RequestServices.GetRequiredService<TimeProvider>().GetUtcNow();
                    var idleEnd = context.Properties.ExpiresUtc ?? now + context.Options.ExpireTimeSpan;
                    RecordSessionEnd(context.HttpContext, idleEnd, context.Principal, security.AbsoluteSessionHours);
                    return Task.CompletedTask;
                };

                // Runs on each signed-in request. If the cookie is renewed (sliding expiration), a new idle
                // period starts now; otherwise the existing expiry stands.
                options.Events.OnCheckSlidingExpiration = context =>
                {
                    var now = context.HttpContext.RequestServices.GetRequiredService<TimeProvider>().GetUtcNow();
                    var idleEnd = context.ShouldRenew || context.Properties.ExpiresUtc is null
                        ? now + context.Options.ExpireTimeSpan
                        : context.Properties.ExpiresUtc.Value;
                    RecordSessionEnd(context.HttpContext, idleEnd, context.Principal, security.AbsoluteSessionHours);
                    return Task.CompletedTask;
                };

                options.Events.OnSigningOut = context =>
                {
                    context.HttpContext.Items.Remove(SessionExpiresItem);
                    return Task.CompletedTask;
                };
            });

        services.AddAuthorizationBuilder()
            // Secure by default: every endpoint needs a signed-in user unless marked [AllowAnonymous].
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())
            .AddPolicy(Policies.Requester, p => p.RequireAuthenticatedUser().RequireRole(nameof(UserRole.Requester)))
            .AddPolicy(Policies.Administrator, p => p.RequireAuthenticatedUser().RequireRole(nameof(UserRole.Administrator)));

        services.AddAntiforgery(options =>
        {
            options.HeaderName = "X-XSRF-TOKEN";
            options.Cookie.Name = CookieName(AntiforgeryCookieName, security.RequireSecureCookies);
            options.Cookie.Path = "/";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = security.RequireSecureCookies ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
        });

        return services;
    }

    /// <summary>Adds the session end time to responses for signed-in users. Call before UseAuthentication.</summary>
    public static IApplicationBuilder UseSessionExpiresHeader(this IApplicationBuilder app) =>
        app.Use((context, next) =>
        {
            context.Response.OnStarting(() =>
            {
                if (context.Response.StatusCode != StatusCodes.Status401Unauthorized
                    && context.Items.TryGetValue(SessionExpiresItem, out var value)
                    && value is DateTimeOffset sessionEnd)
                {
                    context.Response.Headers[SessionExpiresHeader] = sessionEnd.UtcDateTime.ToString("O", CultureInfo.InvariantCulture);
                }

                return Task.CompletedTask;
            });
            return next(context);
        });

    /// <summary>The session ends at the idle expiry or the absolute limit, whichever comes first.</summary>
    private static void RecordSessionEnd(HttpContext httpContext, DateTimeOffset idleEnd, ClaimsPrincipal? principal, double absoluteSessionHours)
    {
        var sessionEnd = idleEnd;
        if (long.TryParse(principal?.FindFirstValue(ClinicSpaceClaims.AuthTime), NumberStyles.Integer, CultureInfo.InvariantCulture, out var authTime))
        {
            var absoluteEnd = DateTimeOffset.FromUnixTimeSeconds(authTime) + TimeSpan.FromHours(absoluteSessionHours);
            if (absoluteEnd < sessionEnd) sessionEnd = absoluteEnd;
        }

        httpContext.Items[SessionExpiresItem] = sessionEnd;
    }
}
