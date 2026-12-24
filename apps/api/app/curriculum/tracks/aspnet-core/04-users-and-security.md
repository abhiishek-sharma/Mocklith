---
title: Users and security
level: intermediate
---

## Signing in with cookies and Identity
HTTP remembers nothing. Each request arrives as if from a stranger. To know that request 2 comes from the person who typed the password in request 1, the server hands out a proof, and the client sends it each time. For websites this proof is usually a **cookie**.

### Claims, identity, principal

ASP.NET Core describes a user with **claims**. A claim is a statement with a type and a value, such as `name = Ana` or `role = Staff`. A set of claims from one source is a `ClaimsIdentity`. The user as a whole is a `ClaimsPrincipal`, which you find as `HttpContext.User`.

An **authentication scheme** is a named way to find out who calls: cookies, bearer tokens, an outside provider. Its handler can do three things. It reads the proof (authenticate). It answers when a sign-in is missing (**challenge**, 401 or a redirect to the login page). It answers when a right is missing (**forbid**, 403).

### Cookies by hand

```csharp
builder.Services
    .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "rental";
        options.Cookie.HttpOnly = true;
        options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.ExpireTimeSpan = TimeSpan.FromHours(8);
        options.SlidingExpiration = true;
    });
builder.Services.AddAuthorization();

app.MapPost("/login", async (LoginInput input, UserStore users, HttpContext http) =>
{
    User? user = await users.CheckPasswordAsync(input.Email, input.Password);
    if (user is null)
    {
        return Results.Problem("Wrong email or password", statusCode: 401);
    }
    var identity = new ClaimsIdentity(
    [
        new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
        new Claim(ClaimTypes.Name, user.Name),
    ], CookieAuthenticationDefaults.AuthenticationScheme);
    await http.SignInAsync(new ClaimsPrincipal(identity));
    return Results.NoContent();
});
```

`SignInAsync` writes the claims into the cookie, encrypted and protected against changes. The server stores nothing. On the next request, `UseAuthentication` decrypts the cookie and sets `HttpContext.User`. `SignOutAsync` tells the browser to delete it.

The settings matter. `HttpOnly` hides the cookie from JavaScript. `Secure` sends it only over HTTPS. `SameSite=Lax` keeps the browser from sending it with form posts from other sites. **Sliding expiration** renews it while the user is active.

Without a sign-in, the handler sends the browser to the page `/Account/Login`. A JSON API should answer 401 instead. Since .NET 10, endpoints that are recognizable as API endpoints do so. In other cases, set the status yourself in `options.Events.OnRedirectToLogin`.

As the cookie carries the claims, they can get old. If you lock an account, its cookie is still valid. Use the event `OnValidatePrincipal` to check now and then whether the user still exists and has the same rights.

### ASP.NET Core Identity

Storing passwords, locking accounts after wrong attempts, confirming addresses, resetting passwords and a second factor are much work and easy to do wrong. **ASP.NET Core Identity** is the ready-made system for users in your own database.

```csharp
public class AppUser : IdentityUser
{
    public string? City { get; set; }
}

public class RentalDb(DbContextOptions<RentalDb> options)
    : IdentityDbContext<AppUser>(options);

builder.Services
    .AddIdentityApiEndpoints<AppUser>(options =>
    {
        options.Password.RequiredLength = 12;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.User.RequireUniqueEmail = true;
    })
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<RentalDb>();

app.MapGroup("/auth").MapIdentityApi<AppUser>();
```

`MapIdentityApi` adds endpoints for register, login, refresh and password reset, for a frontend in JavaScript. For server-rendered sites, `AddDefaultIdentity` brings pages instead. In your code, `UserManager<AppUser>` creates and changes users, and `SignInManager<AppUser>` handles the login itself.

Passwords are stored as a **hash**: a slow one-way calculation with a random salt for each user. Nobody can read the password from the database, and equal passwords look different. Never write such a function yourself and never store a password that can be decrypted.

> Give the same answer for an unknown address and a wrong password, for login and for password reset. Otherwise your form tells strangers who is a customer.

### Cookies, several servers and data protection

The cookie is encrypted by the **data protection** system. Its keys are made on the first start and lie on the machine. If two servers have different keys, a user is signed in on one and unknown on the other. In a container, the keys vanish with each deployment, and everyone must sign in again. So store them in a shared place:

```csharp
builder.Services.AddDataProtection()
    .SetApplicationName("bike-rental")
    .PersistKeysToFileSystem(new DirectoryInfo("/keys"));
```

Protect that folder or use a key store of your platform, since the keys can create valid cookies.

### Exercise

After each deployment to a container, all users are signed out. No code about login has changed. What is the cause, and what do you change?

### Solution

The data protection keys were stored inside the container and were lost with it. The new app has new keys and cannot decrypt the old cookies. Keep the keys outside: on a shared volume, in the database or in a cloud store, and set a fixed application name so that all copies use the same ones.

### Key points

- A user is a set of claims in `HttpContext.User`.
- A scheme can authenticate, challenge (401) and forbid (403).
- The cookie holds encrypted claims, so set `HttpOnly`, `Secure` and `SameSite`, and expect old claims.
- Identity gives you hashed passwords, lockout and reset. Do not build these yourself.
- Data protection keys must be shared and must survive a deployment.

### Questions

Question: What is stored in the ASP.NET Core authentication cookie?
Answer: The user's claims, encrypted and signed by data protection. The server needs no session table. The downside is that a change of rights is seen only when the cookie is renewed or checked.

Question: What is the difference between a challenge and a forbid?
Answer: A challenge is the answer to somebody who is not signed in: 401 or a redirect to the login. A forbid is the answer to a known user without the right: 403.

Question: Users are signed in on one server and unknown on the other. Why?
Answer: The servers do not share the data protection keys, so one cannot decrypt the cookie of the other. Persist the keys in a common place and use the same application name.

Question: Why should you use Identity instead of your own user table with passwords?
Answer: It brings salted slow hashes, lockout, confirmation, reset tokens and two-factor login that have been tested by many. Own code for these is a common source of security holes.

## Bearer tokens, JWT and OpenID Connect
A mobile app or another server has no browser that stores cookies for it. And in a company with ten APIs, each should not have its own login. The usual solution: a central server signs people in and gives out a **token**. The client sends it with each request, and every API can check it alone.

### What a JWT is

```text
GET /rentals HTTP/1.1
Authorization: Bearer eyJhbGciOi...
```

A **JWT** (JSON Web Token) has three parts, separated by dots: a header, a payload and a signature. The payload holds claims:

```json
{
  "iss": "https://login.example.com",
  "aud": "rental-api",
  "sub": "user-318",
  "scope": "rentals.read rentals.write",
  "exp": 1790000000
}
```

`iss` is who issued it, `aud` for which API it is, `sub` which user, and `exp` when it ends. The parts are only encoded, not encrypted. Anyone who has the token can read it, so put no secrets in it. The signature makes sure that nobody has changed it.

"Bearer" means that whoever carries it may use it. A stolen token works for the thief until it expires.

### Checking tokens

```csharp
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.Authority = "https://login.example.com";
        options.Audience = "rental-api";
        options.MapInboundClaims = false;
        options.TokenValidationParameters.NameClaimType = "name";
        options.TokenValidationParameters.RoleClaimType = "roles";
    });
builder.Services.AddAuthorization();
```

This needs the package `Microsoft.AspNetCore.Authentication.JwtBearer`. With `Authority`, the handler loads the public keys of the login server and refreshes them. For each request it checks the signature, the issuer, the audience and the times. No call to the login server is needed, which makes this fast.

The **audience** check is easy to forget and important. Without it, a token that was issued for a harmless newsletter service would also open your payment API.

`MapInboundClaims = false` keeps the claim names as they are in the token. By default some are renamed to long names from an older standard, and people search for `sub` in vain.

### Where tokens come from

Do not invent your own login server. **OAuth 2.0** is the standard for getting tokens, and **OpenID Connect** adds the identity of the user on top. Products and cloud services implement both. Two flows matter:

- **Authorization code with PKCE**: for people. The app sends the user to the login page. The user signs in there, comes back with a short code, and the app exchanges it for tokens. Your app never sees the password.
- **Client credentials**: for programs. A service proves itself with its own secret and gets a token without any user.

You receive up to three tokens. The **access token** goes to APIs. The **ID token** tells the client who signed in, and it is never sent to an API. The **refresh token** gets new access tokens.

A website rendered on the server, or a backend for a browser app, uses `AddOpenIdConnect` together with `AddCookie`: OpenID Connect for the login, and then an ordinary cookie for the browser.

### Short life and revocation

A token that is checked without asking anyone cannot be called back. So keep access tokens short, 5 to 15 minutes, and let the client fetch new ones with the refresh token, which the login server can block at any time. If a lock must act at once, check a list of blocked users in your API and pay for the lookup.

### Where a browser app keeps tokens

Storage that JavaScript can read, such as `localStorage`, can also be read by injected code. For browser apps, the safer way is a small backend that holds the tokens on the server and gives the browser only an `HttpOnly` cookie. This is called **backend for frontend**.

### Cookies or tokens

| Question | Cookie | Bearer token |
|---|---|---|
| Client | browser, same site | mobile apps, services, other APIs |
| Sent by | the browser, by itself | your code |
| Main danger | cross-site request forgery | theft of the token |
| Ending it early | with a check on the server | difficult, so keep it short |

### Exercise

An API gets a valid, signed token from the right issuer, but every request gives 401. The log says `IDX10214: Audience validation failed`. What does it mean, and what is the wrong repair?

### Solution

The token was issued for another API: its `aud` is not the value in `options.Audience`. Either the client asks for a token for the wrong resource, or the setting has a typing mistake. The wrong repair is `ValidateAudience = false`. Then tokens for any service of this issuer would be accepted here.

### Key points

- A JWT is signed and readable, not encrypted.
- Check signature, issuer, audience and expiry. `Authority` and `Audience` set this up.
- Leave the login itself to an OpenID Connect server.
- Access tokens are short because they cannot be called back.

### Questions

Question: How can an API trust a JWT without calling the login server?
Answer: The token is signed with the private key of the login server. The API has the public keys and checks the signature, the issuer, the audience and the expiry itself.

Question: What is the difference between an access token and an ID token?
Answer: The access token is for the API and says what the caller may do. The ID token is for the client application and says who has signed in. An API should not accept ID tokens.

Question: A user is fired. How long can they still use the API with their token?
Answer: Until the access token expires, since it is checked without a central lookup. Short lifetimes and a blocked refresh token limit this to minutes. If that is too long, the API must check a deny list.

Question: Why do you check the audience?
Answer: The same server issues tokens for many APIs. The audience says which one this token is for. Without the check, a token from a less protected service could be used here.

## Authorization: roles, policies and ownership
Now you know who the user is. **Authorization** decides what this user may do. The most common security hole in APIs is not a broken login. It is a missing check here: a signed-in user changes the number in the address and sees the invoice of somebody else.

### Requiring a user

```csharp
app.MapGet("/rentals", ListRentals).RequireAuthorization();
app.MapGet("/bikes", ListBikes).AllowAnonymous();
```

Controllers use the attributes `[Authorize]` and `[AllowAnonymous]`. If each endpoint must remember to ask, one will be forgotten. Turn it around with a **fallback policy**, which applies to every endpoint that says nothing:

```csharp
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build())
    .AddPolicy("CanRefund", policy => policy
        .RequireRole("Finance")
        .RequireClaim("region"));
```

Now everything is closed, and public endpoints say so with `AllowAnonymous`.

### Roles, claims and policies

A **role** is a name such as `Admin`. `RequireRole("Admin", "Owner")` accepts either one. Roles are simple, but code that asks for role names in fifty places is hard to change when the company invents a new role.

A **policy** is a named rule, defined once: `RequireAuthorization("CanRefund")`. All requirements in it must be met. The endpoint says what is done, and the policy says who may. When the rule changes, you change one place.

### Own requirements

A rule with logic consists of a requirement, which holds the data, and a handler, which decides:

```csharp
public record MinimumYears(int Years) : IAuthorizationRequirement;

public class MinimumYearsHandler(IClock clock)
    : AuthorizationHandler<MinimumYears>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context, MinimumYears requirement)
    {
        string? value = context.User.FindFirstValue("member_since");
        if (DateOnly.TryParse(value, CultureInfo.InvariantCulture, out var since)
            && since.AddYears(requirement.Years)
                <= DateOnly.FromDateTime(clock.Now.UtcDateTime))
        {
            context.Succeed(requirement);
        }
        return Task.CompletedTask;
    }
}

builder.Services.AddSingleton<IAuthorizationHandler, MinimumYearsHandler>();
```

Not calling `Succeed` means "I do not allow it". Another handler for the same requirement may still allow it, so several handlers work like "or". Several requirements in a policy work like "and". `context.Fail()` forbids for good, whatever others say.

### Who owns this record

A policy on the endpoint runs before your handler. It knows the user and the route, but not the rental, because nobody has loaded it. Ownership is therefore checked in the code. The simplest and safest form puts the owner into the query:

```csharp
group.MapGet("/{id:int}", async (
    int id, ClaimsPrincipal user, RentalDb db, CancellationToken stop) =>
{
    string userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
    RentalView? view = await db.Rentals
        .Where(r => r.Id == id && r.UserId == userId)
        .Select(r => new RentalView(r.Id, r.Bike.Model, r.StartedAt))
        .SingleOrDefaultAsync(stop);
    return view is null ? Results.NotFound() : Results.Ok(view);
});
```

A stranger gets 404 and does not even learn that the rental exists. The user id comes from the signed proof, never from the request body or the query.

If the rule is more complex, use **resource-based authorization**:

```csharp
Rental? rental = await db.Rentals.FindAsync([id], stop);
if (rental is null)
{
    return Results.NotFound();
}
AuthorizationResult result =
    await authorization.AuthorizeAsync(user, rental, "CanEditRental");
if (!result.Succeeded)
{
    return Results.Forbid();
}
```

`authorization` is an injected `IAuthorizationService`. The handler derives from `AuthorizationHandler<TRequirement, Rental>` and gets the loaded rental. The rule stays in one class, and pages, APIs and jobs can ask it.

### 401 or 403

401 says: I do not know you, sign in. 403 says: I know you, and you may not. A client that gets 401 sends the user to the login. If you answer 401 for a missing right, the user signs in again and again in a circle.

> Hiding a button in the page is no protection. Every rule must be checked on the server.

### Exercise

`PUT /rentals/{id}` takes a body with `UserId` and `Days`, and the code updates the rental if `input.UserId` equals the owner in the database. Any signed-in user can call it. What is wrong?

### Solution

The caller writes the `UserId` in the body, so an attacker simply enters the id of the victim. The identity must come from `HttpContext.User`. Remove `UserId` from the input, read the id from the claims, and load the rental with both conditions, id and owner.

### Key points

- Close everything with a fallback policy and open single endpoints.
- Policies name an ability, and roles are one possible ingredient.
- A policy on the endpoint cannot know the owner of a record. Check it in the query or with `IAuthorizationService`.
- The user id comes from the claims and never from the input.

### Questions

Question: What is the difference between 401 and 403?
Answer: 401 means that the caller is not identified, so signing in can help. 403 means that the caller is known but lacks the right, so signing in again does not help.

Question: Why are policies better than role names in the code?
Answer: The endpoint names the ability, and the rule stands in one place. If another role gets the right, one definition changes. Policies can also use claims and own logic.

Question: A signed-in user can read other people's orders by changing the id in the URL. What is this called, and how do you fix it?
Answer: It is broken object level authorization, also called an insecure direct object reference. Load the record with the user id from the claims in the condition, or call the authorization service with the loaded record.

Question: How do several handlers and several requirements combine?
Answer: All requirements of a policy must succeed. For one requirement, it is enough that one of its handlers succeeds, unless some handler calls Fail.

## Protecting the application
The framework protects you from several attacks by default. Some you must switch on, and some you can open by mistake. This lesson goes through them from the view of an attacker.

### Injection and script attacks

**SQL injection** happens when input becomes part of a command. LINQ sends values as parameters. So does `FromSql($"... {name}")`, although it looks like joined text. Dangerous is `FromSqlRaw` with a string that you have built from input.

**Cross-site scripting** (XSS) happens when input is shown as HTML and runs in the browser of others. Razor encodes everything that you write with `@`. `Html.Raw(value)` switches that off, so use it only for text that a sanitizer has cleaned. A **Content-Security-Policy** header is a second wall, because it lets the browser refuse inline scripts.

### Cross-site request forgery

A user is signed in at your site with a cookie. Another site contains a hidden form that posts to your `/transfer`. The browser may send the cookie along, and your server sees a valid user. This is **CSRF**.

`SameSite` cookies stop most of it. For HTML forms, add **antiforgery tokens**: a hidden random value that the other site cannot know. Razor Pages and forms with tag helpers do so by themselves. For minimal endpoints that read forms, call `AddAntiforgery()` and `UseAntiforgery()`. APIs that accept only bearer tokens are not affected, since the browser never sends such a token by itself.

### CORS

A browser does not let a script from `https://shop.example.com` read answers of `https://api.example.com` unless the API agrees. This agreement is **CORS**, cross-origin resource sharing:

```csharp
builder.Services.AddCors(options =>
    options.AddPolicy("web", policy => policy
        .WithOrigins("https://shop.example.com")
        .WithMethods("GET", "POST")
        .WithHeaders("Content-Type", "Authorization")
        .AllowCredentials()));

app.UseCors("web");
```

Name exact origins, without a slash at the end. `AllowAnyOrigin` together with `AllowCredentials` is refused with an exception. The workaround `SetIsOriginAllowed(_ => true)` opens your signed-in users to every site. CORS protects users of browsers. It does not keep other programs away from the API, so it never replaces authorization.

### HTTPS and headers

`UseHttpsRedirection` sends HTTP callers to HTTPS. `UseHsts` tells browsers to use only HTTPS in the future. Behind a proxy that ends HTTPS, the app must learn the original protocol from forwarded headers, or it redirects in circles. The deployment lesson shows this.

### Rate limiting

Without limits, one client can try a million passwords or occupy all resources.

```csharp
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("login", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(1),
            }));
});

app.UseRateLimiter();
app.MapPost("/login", Login).RequireRateLimiting("login");
```

A **partition** has its own counter, here one for each address. The counters live in the memory of one process. With four servers, a client gets four times the limit, so a limit in the gateway or in a shared store is better for large systems. There are four algorithms: fixed window, sliding window, token bucket (allows short bursts) and concurrency (how many at the same time).

### Uploads and size

Kestrel limits a request body to about 30 MB. Keep limits low where you can. Never use the file name from the client as a path: `../../app.dll` is a name too. Create your own name, store files outside the folder of static files, check the content and not only the ending, and scan files that others will download.

### Requests to addresses from users

If your server fetches an address that a user gave, for a preview picture for example, the user can name an internal address and reach services behind your firewall. This is **server-side request forgery**. Allow only known hosts, refuse private addresses, and do not follow redirects blindly.

### Dependencies and secrets

Known holes in packages are found by `dotnet list package --vulnerable --include-transitive`. Run it in the build. Install the monthly updates of .NET, because they contain security fixes. Secrets stay out of the repository, the logs and the error messages.

### Exercise

Review this endpoint and name four problems:

```csharp
app.MapPost("/avatar", async (IFormFile file, string userId) =>
{
    var path = Path.Combine("wwwroot/avatars", file.FileName);
    await using var target = File.Create(path);
    await file.CopyToAsync(target);
    return Results.Ok(path);
}).DisableAntiforgery();
```

### Solution

The user id comes from the query, so anybody can act for anybody, and there is no authorization at all. The file name comes from the client, so a path can lead out of the folder or overwrite other files. Neither type nor size is checked, and the file lies in the public folder, so an uploaded HTML page would run under your domain. Antiforgery is off, although a cookie login would need it. Also, the answer shows a path of the server.

### Key points

- Values as parameters and encoded output stop most injections. Raw variants switch the protection off.
- CSRF concerns cookies: use `SameSite` and antiforgery tokens.
- CORS is a rule for browsers and no access control.
- Limit rates, sizes and file names, and never trust an address or a name from the client.

### Questions

Question: Does CORS protect your API from unauthorized access?
Answer: No. It only tells browsers whether a script from another origin may read the answer. Other programs ignore it. Access is protected by authentication and authorization.

Question: Why do APIs with bearer tokens not need antiforgery tokens?
Answer: The attack works because the browser adds cookies to requests from other sites by itself. A bearer token is added by the script of the client, so another site cannot make the browser send it.

Question: Is FromSql with an interpolated string open to SQL injection?
Answer: No, EF Core turns the inserted values into parameters. The danger is FromSqlRaw with text that was joined before, because then the input is part of the command.

Question: The rate limit is 100 per minute, but a client reaches 400. Why?
Answer: The built-in limiter counts in the memory of one process, and four copies are running. Limit in the gateway or keep the counter in a shared store.
