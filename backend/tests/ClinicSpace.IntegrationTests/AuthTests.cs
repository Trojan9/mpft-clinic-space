using System.Globalization;
using System.Net;
using ClinicSpace.Api.Security;
using ClinicSpace.Application.Auth;
using ClinicSpace.Domain.Users;
using ClinicSpace.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace ClinicSpace.IntegrationTests;

[Collection(ApiCollection.Name)]
public class AuthTests(ClinicSpaceAppFixture app)
{
    [Fact]
    public async Task Sign_in_returns_the_profile_without_secrets_and_sets_an_HttpOnly_session_cookie()
    {
        using var session = app.Anonymous();
        await session.PrimeCsrfAsync();

        var response = await session.PostAsync("/api/auth/login", new { username = "SARAH.KHAN", password = ClinicSpaceAppFixture.DemoPassword });

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadAsStringAsync();
        body.Should().Contain("\"role\":\"Requester\"").And.NotContainAny("password", "Password", "hash");
        response.Headers.GetValues("Set-Cookie").Should().Contain(c =>
            c.StartsWith("mcs_session=", StringComparison.Ordinal)
            && c.Contains("httponly", StringComparison.OrdinalIgnoreCase)
            && c.Contains("samesite=strict", StringComparison.OrdinalIgnoreCase));

        var me = await session.GetJsonAsync<UserDto>("/api/auth/me");
        me.Username.Should().Be("sarah.khan");
        me.Role.Should().Be(UserRole.Requester);
    }

    [Theory]
    [InlineData("sarah.khan", "wrong-password")]
    [InlineData("no.such.user", "whatever-password")]
    public async Task Failed_sign_in_gives_the_same_generic_message(string username, string password)
    {
        using var session = app.Anonymous();
        await session.PrimeCsrfAsync();

        var response = await session.PostAsync("/api/auth/login", new { username, password });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await response.Content.ReadAsStringAsync()).Should().Contain("Incorrect username or password");
    }

    [Fact]
    public async Task Account_locks_after_five_failures_even_with_the_right_password()
    {
        const string username = "lockout.test";
        await CreateUserAsync(username, UserRole.Requester);
        using var session = app.Anonymous();
        await session.PrimeCsrfAsync();

        for (var i = 0; i < 5; i++)
        {
            (await session.PostAsync("/api/auth/login", new { username, password = "wrong" })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        }

        var correct = await session.PostAsync("/api/auth/login", new { username, password = ClinicSpaceAppFixture.DemoPassword });
        correct.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Inactive_users_cannot_sign_in()
    {
        const string username = "inactive.test";
        await CreateUserAsync(username, UserRole.Requester, isActive: false);
        using var session = app.Anonymous();
        await session.PrimeCsrfAsync();

        var response = await session.PostAsync("/api/auth/login", new { username, password = ClinicSpaceAppFixture.DemoPassword });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Disabling_an_account_ends_its_existing_session()
    {
        const string username = "disable.me";
        await CreateUserAsync(username, UserRole.Requester);
        using var session = await app.SignInAsync(username);
        (await session.GetAsync("/api/auth/me")).StatusCode.Should().Be(HttpStatusCode.OK);

        await app.WithDbAsync(async db =>
        {
            var user = db.Users.Single(u => u.Username == username);
            user.IsActive = false;
            await db.SaveChangesAsync();
        });

        (await session.GetAsync("/api/requests/mine")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Sign_out_ends_the_session()
    {
        using var session = await app.SignInAsync("james.wright");

        (await session.PostAsync("/api/auth/logout", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        (await session.GetAsync("/api/auth/me")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Post_without_the_anti_forgery_header_is_refused()
    {
        using var session = await app.SignInAsync("sarah.khan");
        var buildingId = await Requests.AnyBuildingIdAsync(app);

        var response = await session.PostAsync("/api/requests", Requests.Valid(buildingId), includeCsrfHeader: false);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).Should().Contain("csrf_invalid");
    }

    [Theory]
    [InlineData("/api/requests/mine")]
    [InlineData("/api/requests")]
    [InlineData("/api/locations/regions")]
    [InlineData("/api/auth/me")]
    public async Task Protected_endpoints_return_401_when_not_signed_in(string url)
    {
        using var session = app.Anonymous();

        (await session.GetAsync(url)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Overlong_passwords_are_rejected_before_hashing()
    {
        using var session = app.Anonymous();
        await session.PrimeCsrfAsync();

        var response = await session.PostAsync("/api/auth/login", new { username = "sarah.khan", password = new string('x', 129) });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Signed_in_responses_say_when_the_session_will_end()
    {
        using var session = app.Anonymous();
        await session.PrimeCsrfAsync();
        var before = DateTimeOffset.UtcNow;

        var login = await session.PostAsync("/api/auth/login", new { username = "sarah.khan", password = ClinicSpaceAppFixture.DemoPassword });
        var me = await session.GetAsync("/api/auth/me");

        foreach (var response in new[] { login, me })
        {
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            var sessionEnd = ReadSessionEnd(response);
            sessionEnd.Should().NotBeNull($"{response.RequestMessage?.RequestUri} should carry {AuthenticationSetup.SessionExpiresHeader}");
            // The idle timeout is 30 minutes and well inside the 8-hour absolute limit.
            sessionEnd!.Value.Should().BeAfter(before.AddMinutes(29)).And.BeBefore(DateTimeOffset.UtcNow.AddMinutes(31));
        }
    }

    [Fact]
    public async Task Anonymous_and_signed_out_responses_do_not_carry_a_session_end()
    {
        using var session = app.Anonymous();
        var anonymous = await session.GetAsync("/api/auth/me");
        anonymous.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        ReadSessionEnd(anonymous).Should().BeNull();

        using var signedIn = await app.SignInAsync("sarah.khan");
        var logout = await signedIn.PostAsync("/api/auth/logout", null);
        logout.StatusCode.Should().Be(HttpStatusCode.NoContent);
        ReadSessionEnd(logout).Should().BeNull();
    }

    [Theory]
    [InlineData(true, "__Host-mcs_session")]
    [InlineData(false, "mcs_session")]
    public void Cookies_get_the_Host_prefix_when_served_over_HTTPS(bool secure, string expected) =>
        AuthenticationSetup.CookieName(AuthenticationSetup.SessionCookieName, secure).Should().Be(expected);

    private static DateTimeOffset? ReadSessionEnd(HttpResponseMessage response) =>
        response.Headers.TryGetValues(AuthenticationSetup.SessionExpiresHeader, out var values)
            ? DateTimeOffset.Parse(values.Single(), CultureInfo.InvariantCulture)
            : null;

    private Task CreateUserAsync(string username, UserRole role, bool isActive = true) =>
        app.WithDbAsync(async db =>
        {
            if (db.Users.Any(u => u.Username == username))
            {
                return;
            }

            await using var scope = app.Factory.Services.CreateAsyncScope();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();
            var user = new User
            {
                Username = username,
                NormalizedUsername = User.Normalize(username),
                DisplayName = "Test " + username,
                Email = username + "@clinicspace.test",
                Role = role,
                IsActive = isActive,
            };
            user.PasswordHash = hasher.HashPassword(user, ClinicSpaceAppFixture.DemoPassword);
            db.Users.Add(user);
            await db.SaveChangesAsync();
        });
}
