---
title: Spring Security
level: intermediate
---

## The filter chain, users and passwords
Security answers two questions. **Authentication**: who is calling? **Authorization**: may this caller do this? Spring Security answers both before your controller runs. Add `spring-boot-starter-security`, and at once every path needs a sign-in. Boot creates one user named `user` with a random password in the start log. This is a safe start, not something for production.

### Where it sits

Spring Security is one servlet filter that contains a chain of smaller filters. For each request they run in a fixed order:

1. Load the caller of an earlier request, for example from the session.
2. Protect against forged form posts (CSRF, next lesson).
3. Look for credentials in this request: a form, a header, a token.
4. If there is still nobody, set an anonymous caller.
5. Turn security errors into answers: 401 or 403.
6. Check the rules for this path.

If a filter says no, the controller is never reached. The caller is stored in the `SecurityContextHolder`, which belongs to the current thread, and is removed at the end of the request.

You describe the chain with a bean:

```java
@Configuration
class SecurityConfig {
    @Bean
    SecurityFilterChain web(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(rules -> rules
                .requestMatchers("/", "/css/**", "/signup").permitAll()
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .formLogin(Customizer.withDefaults());
        return http.build();
    }
}
```

Each part of `http` adds or changes filters. As soon as you define this bean, the default chain of Boot is gone, and only your rules count. Rules are read from top to bottom, and the first match decides. End with `anyRequest().authenticated()`, so that a new path is closed until somebody opens it on purpose.

You can define several chains. A chain with `http.securityMatcher("/api/**")` and `@Order(1)` handles the API, and another one the web pages.

### How a password is checked

The parts of a sign-in with a password work together like this:

- The login filter reads name and password from the request.
- The `AuthenticationManager` passes them to a provider that knows this kind of credentials.
- The `DaoAuthenticationProvider` asks your `UserDetailsService` for the user, and a `PasswordEncoder` compares the passwords.
- The result is an `Authentication` object with the name and the **authorities**, the rights of the user.

You write only the part that knows your table:

```java
@Service
class ShopUserDetailsService implements UserDetailsService {
    private final AccountRepository accounts;

    ShopUserDetailsService(AccountRepository accounts) {
        this.accounts = accounts;
    }

    @Override
    public UserDetails loadUserByUsername(String email) {
        Account account = accounts.findByEmail(email)
            .orElseThrow(() -> new UsernameNotFoundException("no such user"));
        return User.withUsername(account.getEmail())
            .password(account.getPasswordHash())
            .roles(account.getRole())
            .build();
    }
}
```

### Storing passwords

Never store the password itself, and never use a fast hash such as SHA-256. A stolen table could be tested with billions of guesses per second. Use a slow hash made for passwords.

```java
@Bean
PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
}
```

`encoder.encode("...")` gives a text such as `{bcrypt}$2a$10$...`. It contains the method, the cost and a random **salt**, so two users with the same password have different hashes. `encoder.matches(raw, stored)` checks one. You cannot decode it, only compare. The prefix lets you change the method later: new passwords use the new one, and old ones still work.

### Mistakes that help attackers

- Telling "unknown user" and "wrong password" apart. It shows which addresses have an account. Spring gives the same answer for both, and even does the hash work when the user does not exist, so that the time is the same. Do the same in your sign-up and "forgot password" pages.
- No limit on attempts. Spring Security does not count failed logins for you. Limit them for each account and each address, for example with a counter in Redis.
- Writing `web.ignoring()` for paths. They lose all protection, even safe headers. Use `permitAll()`.

### Getting the current user

```java
@GetMapping("/me")
String me(@AuthenticationPrincipal UserDetails user) {
    return user.getUsername();
}
```

`Authentication` or `Principal` as a parameter works too. In a service, prefer to pass the user id as a normal parameter, because then the method works in jobs and tests as well.

> `hasRole("ADMIN")` looks for the authority `ROLE_ADMIN`. The prefix is added for you by `hasRole` and `roles(...)`, but not by `hasAuthority`. A mix of both is the most frequent reason for a 403 that nobody understands.

### Exercise

The rules are, in this order: `anyRequest().authenticated()`, then `requestMatchers("/health").permitAll()`. What happens? And the table stores `ADMIN`, loaded with `.authorities("ADMIN")`, while the rule says `hasRole("ADMIN")`. What does an administrator see?

### Solution

Spring Security refuses to start with rules after `anyRequest`, because they could never be reached. Put special rules first. In the second case the administrator gets 403: the rule looks for `ROLE_ADMIN`, but the user has only `ADMIN`. Load the user with `.roles("ADMIN")`, or write the rule as `hasAuthority("ADMIN")`.

### Key points

- Security is a chain of filters in front of the controllers.
- The first matching rule wins. Close everything at the end.
- You provide a `UserDetailsService` and a `PasswordEncoder`, and Spring does the rest.
- Hash passwords with a slow, salted method and never tell which part was wrong.
- `hasRole("X")` means the authority `ROLE_X`.

### Questions

Question: How does Spring Security process a request?
Answer: A servlet filter passes it through a chain of security filters. They load or establish the caller, check CSRF, turn errors into 401 or 403 and check the rules for the path. Only then does the DispatcherServlet call the controller.

Question: Why bcrypt and not SHA-256 for passwords?
Answer: SHA-256 is made to be fast, so an attacker with the table can try billions of passwords per second. bcrypt is slow on purpose, its cost can be raised, and it stores a random salt, so equal passwords have different hashes and prepared tables are useless.

Question: What is the difference between a role and an authority in Spring Security?
Answer: An authority is any granted right as text. A role is an authority with the prefix ROLE_. hasRole adds this prefix and hasAuthority compares the exact text. If data and rule use different forms, access is denied.

Question: What does the delegating password encoder do?
Answer: It writes the name of the method in front of each hash, for example {bcrypt}, and uses that prefix to choose the method when checking. So you can move to a stronger method for new passwords while old hashes keep working.

## Sessions, CSRF and access rules
HTTP forgets the caller after each request. Two ways exist to remember a sign-in: a session on the server, or a token that the client holds. This lesson is about sessions, which are the best choice for pages in a browser.

### How a session works

After a successful login, the server stores the security context in the **session**, a small store in its memory, and sends its random id in the cookie `JSESSIONID`. The browser sends the cookie with every request, and the server finds the session again. To log out, the server throws the session away, and the cookie is worthless.

Set the cookie flags on purpose:

```yaml
server:
  servlet:
    session:
      timeout: 30m
      cookie:
        http-only: true
        secure: true
        same-site: lax
```

`http-only` hides the cookie from JavaScript, `secure` sends it only over HTTPS, and `same-site` stops browsers from adding it to most requests that come from other sites. At login Spring also changes the session id. Otherwise an attacker could give a victim a known id before the login and use it afterwards, which is called **session fixation**.

With two copies of the service, a session in the memory of copy A is unknown to copy B. **Spring Session** stores sessions in Redis or in the database, so every copy finds them, and a restart signs nobody out.

### CSRF

The browser adds cookies by itself. So a foreign page can contain a hidden form that posts to `bank.example.com/transfer`, and the request carries the cookie of the victim. This is **cross-site request forgery**. Spring Security protects by default: every request that changes something (POST, PUT, PATCH, DELETE) must also carry a secret token that a foreign page cannot read. Without it, the answer is 403.

This is why the first POST in a new project often fails. Do not just switch CSRF off. Decide by the way the caller is known:

| How the client proves itself | CSRF protection |
|---|---|
| Session cookie, server pages | keep it, page templates add the token to forms |
| Session cookie, JavaScript app | keep it, the app sends the token as a header |
| Token in the `Authorization` header | not needed, browsers never add it by themselves |

For the second row, current versions offer `csrf(csrf -> csrf.spa())`: the token comes in a readable cookie, and the app copies it into a header.

### Rules for methods

Rules by path protect the entrance. Rules on methods protect the business, whichever way a call takes. Switch them on once with `@EnableMethodSecurity`.

```java
@Service
class InvoiceService {
    @PreAuthorize("hasRole('ACCOUNTING')")
    public void cancel(long invoiceId) { /* ... */ }

    @PreAuthorize("#customerId == authentication.name or hasRole('SUPPORT')")
    public List<InvoiceView> forCustomer(String customerId) { /* ... */ }

    @PostAuthorize("returnObject.owner == authentication.name")
    public InvoiceView one(long id) { /* ... */ }
}
```

`#customerId` is the parameter of the method, and `authentication` is the caller. `@PostAuthorize` runs after the method, so use it only for reading. Because these annotations work through a proxy, the self-invocation rule holds here too: a call from inside the same class is not checked.

### The hole that rules by role leave open

`GET /invoices/1001` works for customer Mina. She changes the address to `1002` and sees the invoice of Ben. She was signed in, and she had the role `CUSTOMER`, so every rule by path was satisfied. This is called **insecure direct object reference**, or broken object level authorization, and it is among the most common real holes in APIs.

The best protection is a query that cannot find foreign data:

```java
Optional<Invoice> findByIdAndCustomerId(long id, long customerId);
```

Take `customerId` from the signed-in user, never from the request. If nothing is found, answer 404, so that Mina does not even learn that the number exists.

### 401 and 403

If nobody is signed in, the `AuthenticationEntryPoint` answers: a redirect to the login page for browsers, or 401 for APIs. If the caller is known but not allowed, the `AccessDeniedHandler` answers 403.

One trap connects this with the lesson on errors. `@PreAuthorize` throws `AccessDeniedException` inside the controller call. If your advice class has a general handler for `Exception`, it catches this and answers 500. Add a handler that throws the exception on, so that Spring Security can answer:

```java
@ExceptionHandler({AccessDeniedException.class, AuthenticationException.class})
void leaveToSecurity(RuntimeException e) {
    throw e;
}
```

> To see why a request was refused, set `logging.level.org.springframework.security=debug`. The log names the filter and the rule.

### Exercise

A support tool lets staff read orders of all customers, while customers may read only their own. Write the signature and rule or query for `GET /orders/{id}`, and say what a customer gets for a foreign order.

### Solution

```java
public OrderView get(long id, Caller caller) {
    Optional<Order> order = caller.isStaff()
        ? orders.findById(id)
        : orders.findByIdAndCustomerId(id, caller.customerId());
    return order.map(OrderView::of)
        .orElseThrow(() -> new NotFoundException("order " + id));
}
```

`Caller` is a small record that the controller fills from the authentication. A customer gets 404 for a foreign order, the same answer as for a number that does not exist. The rule sits in the query, so a later change of the controller cannot remove it by accident.

### Key points

- A session lives on the server, and the cookie holds only its id. Logout works at once.
- Set `http-only`, `secure` and `same-site`, and share sessions when you run several copies.
- Cookies need CSRF protection. Tokens in the `Authorization` header do not.
- Check who owns the object, not only the role.
- A general exception handler must let security exceptions pass.

### Questions

Question: What is CSRF, and when can you switch the protection off?
Answer: A foreign site makes the victim's browser send a request, and the browser adds the session cookie by itself. A secret token in the request stops this. If the API accepts no cookies and only tokens in the Authorization header, browsers add nothing by themselves, and the protection can be off.

Question: A signed-in customer changes the id in the URL and sees another customer's invoice. What is missing?
Answer: A check on the object itself. Role rules only say that customers may read invoices. The query must include the owner taken from the signed-in user, for example findByIdAndCustomerId, and answer 404 if nothing fits.

Question: What happens to sessions when you run two instances?
Answer: By default a session lives in the memory of one instance, so the other one treats the user as signed out. Store sessions in a shared place with Spring Session, or let the load balancer send a user always to the same instance, which loses sessions at each restart.

Question: Why add @PreAuthorize when the paths already have rules?
Answer: Paths protect one entrance. The same service can be called by another controller, a listener or a job, and a new path may be forgotten in the rules. Rules on methods stay with the action and can look at its parameters.

## JWT access tokens
A mobile app or another service does not keep cookies well. It sends a **token** with each request instead: `Authorization: Bearer eyJ...`. "Bearer" means that whoever holds it is accepted, so it must be guarded like a password.

### What is inside

A **JWT**, a JSON web token, has three parts joined by dots: a header, a body with **claims**, and a signature. The first two are JSON in Base64 form. Base64 is a spelling and not encryption, so everybody can read them. The signature proves that nobody changed them. This program builds one with a shared key:

```java
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public class Main {
    static final byte[] KEY = "only-a-demo-key-for-this-lesson!".getBytes();

    static String encode(byte[] data) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(data);
    }

    static String sign(String text) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(KEY, "HmacSHA256"));
        return encode(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    }

    static boolean valid(String token) throws Exception {
        int dot = token.lastIndexOf('.');
        byte[] expected = sign(token.substring(0, dot)).getBytes();
        byte[] actual = token.substring(dot + 1).getBytes();
        return MessageDigest.isEqual(expected, actual);
    }

    public static void main(String[] args) throws Exception {
        String head = encode("{\"alg\":\"HS256\"}".getBytes());
        String body = encode("{\"sub\":\"42\",\"role\":\"user\"}".getBytes());
        String token = head + "." + body + "." + sign(head + "." + body);
        System.out.println(body);
        System.out.println(new String(Base64.getUrlDecoder().decode(body)));
        System.out.println(valid(token));

        String forged = encode("{\"sub\":\"42\",\"role\":\"admin\"}".getBytes());
        System.out.println(valid(token.replace(body, forged)));
    }
}
```

Output:
```text
eyJzdWIiOiI0MiIsInJvbGUiOiJ1c2VyIn0
{"sub":"42","role":"user"}
true
false
```

The forged body with `admin` fails, because its signature does not fit. This shows the principle only. In real code never write this yourself; use the library that Spring brings.

Usual claims are `sub` (the user), `iss` (who issued it), `aud` (for whom it is meant), `exp` (when it ends) and `iat` (when it was made).

### Checking tokens in Spring Boot

An API that accepts tokens is called a **resource server**. A separate **authorization server** signs people in and issues the tokens. It signs with a private key, and your API needs only the public key. So the API cannot create tokens, and a stolen API server does not give an attacker that power.

Add the resource server starter (`spring-boot-starter-security-oauth2-resource-server`, in Boot 3 without `security-` in the name), and set the address of the issuer:

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://login.example.com
          audiences: shop-api
```

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http
        .authorizeHttpRequests(rules -> rules
            .requestMatchers(HttpMethod.GET, "/api/products/**").permitAll()
            .requestMatchers("/api/orders/**").hasAuthority("SCOPE_orders")
            .anyRequest().authenticated())
        .oauth2ResourceServer(server -> server.jwt(Customizer.withDefaults()))
        .sessionManagement(session -> session
            .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(csrf -> csrf.disable());
    return http.build();
}
```

Boot loads the public keys from the issuer. For each request, Spring checks the signature, `exp`, `iss` and `aud`. Then it creates authorities: the claim `scope` with the value `orders` becomes `SCOPE_orders`. `STATELESS` means that no session is made, and CSRF protection can be off, because no cookie is accepted.

If the issuer puts roles into another claim, translate them:

```java
@Bean
JwtAuthenticationConverter jwtConverter() {
    var authorities = new JwtGrantedAuthoritiesConverter();
    authorities.setAuthoritiesClaimName("roles");
    authorities.setAuthorityPrefix("ROLE_");
    var converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(authorities);
    return converter;
}
```

In the controller, `@AuthenticationPrincipal Jwt jwt` gives the token, and `jwt.getSubject()` the user id.

### The weak side

The API does not ask anybody whether a token is still good. That is why it is fast and works with many copies. It is also why you cannot take a token back. If a phone is stolen or a user loses a right, the token works until `exp`.

The usual answer is a pair of tokens. The **access token** lives 5 to 15 minutes. A **refresh token** lives for days, is stored in the database of the authorization server and is used only there, to get a new access token. To lock somebody out, delete the refresh token. If you need it to work at once, keep a list of blocked token ids in Redis, and accept that you then ask a store for each request.

### Session or token?

| Point | Session | JWT |
|---|---|---|
| State | on the server | in the token |
| Log out at once | yes | no |
| Several services | need a shared store | check by themselves |
| Danger in the browser | CSRF | theft by scripts, if stored in the page |

For a web application with its own server, a session is simpler and safer. Tokens fit mobile apps and calls between services. Do not store tokens in the local storage of a browser: every script on the page can read it.

> Put no secrets and no private data into a JWT, because anybody who sees it can read it. Keep it small, since it travels with every request.

### Exercise

A colleague proposes tokens that are valid for 30 days, "so that nobody must sign in again". Name the problem and design something that keeps the comfort.

### Solution

A stolen token would work for up to 30 days, and nobody could stop it. Use an access token for ten minutes and a refresh token for 30 days. The app gets a new access token in the background, so the user notices nothing. The refresh token is stored on the server, is replaced each time it is used, and can be deleted. If an old refresh token comes again, somebody has copied it, so all tokens of that sign-in are deleted.

### Key points

- A JWT is signed, not encrypted. Everybody can read it, nobody can change it.
- The resource server checks signature, end time, issuer and audience.
- Prefer a private key at the issuer and only the public key at the API.
- A JWT cannot be taken back, so keep access tokens short and refresh tokens on the server.

### Questions

Question: Can a client change the role in its JWT?
Answer: It can change the text, but then the signature no longer fits, and the server refuses the token. Without the key it cannot make a new signature. The server must of course check the signature and accept only the expected algorithm.

Question: How do you log a user out when you use JWTs?
Answer: The access token cannot be taken back, so it must be short, for example ten minutes. Logout deletes the refresh token on the server, and no new access token is issued. If it has to work at once, the API must check a list of blocked token ids, which costs a lookup.

Question: Why sign tokens with a private key and not a shared secret when there are several services?
Answer: With a shared secret every service that can check tokens can also create them, so one broken service endangers all. With a key pair only the authorization server can sign, and services hold just the public key, which may be known to all.

Question: Where should a browser application keep its token?
Answer: Best nowhere in the page. Let a small server part hold the tokens and give the browser an http-only session cookie. Local storage can be read by any script that gets into the page, so one injected script steals the token.

## OAuth 2 and OpenID Connect
Your shop should let people sign in with an account that they already have, and a partner tool should read orders of a user, but only orders. In neither case should anybody type a password into a foreign program. **OAuth 2** solves this: a user allows an application to do certain things, and the application gets a token with exactly these rights.

### The four roles

| Role | In the example |
|---|---|
| Resource owner | the user |
| Client | the partner tool that wants access |
| Authorization server | the place where the user signs in |
| Resource server | your API with the orders |

OAuth is about rights: "this program may read orders". It does not say who the user is. **OpenID Connect**, OIDC, adds that. The client also gets an **ID token**, a JWT that says who signed in, when and by whom. In short: the ID token is for the client, the access token is for the API. An API must not accept an ID token.

### The authorization code flow

This is the flow for everything with a person in front of it:

1. The client sends the browser to the authorization server, with its client id, the wanted **scopes**, a random `state` and a redirect address.
2. The user signs in there and agrees. The client never sees the password.
3. The server sends the browser back to the redirect address with a short-lived **code**.
4. The client sends the code to the server directly, together with its proof, and gets the tokens.

Why the detour with a code? Addresses end up in browser histories and logs. A code from there is useless without the second step, which goes from server to server. **PKCE** protects this step also for apps that cannot keep a secret: the client makes a random value, sends its hash in step 1 and the value itself in step 4. Only who started the flow can finish it. Use PKCE for all clients. `state` makes sure that the answer belongs to a flow that this browser started.

### Sign-in with a provider

Add the OAuth client starter. The rest is configuration:

```yaml
spring:
  security:
    oauth2:
      client:
        registration:
          company:
            client-id: shop-web
            client-secret: ${OAUTH_CLIENT_SECRET}
            authorization-grant-type: authorization_code
            redirect-uri: "{baseUrl}/login/oauth2/code/{registrationId}"
            scope: openid, profile, email
        provider:
          company:
            issuer-uri: https://login.example.com
```

```java
http
    .authorizeHttpRequests(rules -> rules.anyRequest().authenticated())
    .oauth2Login(Customizer.withDefaults());
```

The address `/oauth2/authorization/company` starts the flow. After it, Spring creates a normal session, so the browser holds only the session cookie, and the tokens stay on the server. In a controller, `@AuthenticationPrincipal OidcUser user` gives the claims.

To connect the person with your own account table, use the pair of issuer and `sub`. This pair never changes. A mail address can change, and it can be given to another person later. Link by mail address only if the claim `email_verified` is true and you trust the provider.

### Service to service

A nightly job has no user. It uses the **client credentials** flow: the client sends its own id and secret and gets a token for itself. In Spring, a registration with `authorization-grant-type: client_credentials` and an interceptor on the HTTP client fetch the token, keep it and renew it.

| Situation | Flow |
|---|---|
| Web app with a server | authorization code with PKCE |
| Mobile or browser app | authorization code with PKCE, no secret |
| Job or service without a user | client credentials |
| Television without a keyboard | device code |

Older texts show two more, the implicit flow and the password flow. Do not use them. The first puts tokens into addresses, and the second gives the password to the client.

### Passing the user on

Service A receives a token of a user and calls service B. It can pass the same token on, if B is in its audience. It can exchange it for a new token made for B with fewer rights, which is called token exchange. Or it calls B with its own client credentials and names the user as data, which means that B must trust A completely. Decide this on purpose, because it defines what a broken service can do.

### Who issues the tokens?

Do not write an authorization server by hand. Use the one of your company, a hosted product, an open source server such as Keycloak, or Spring Authorization Server, a library to build one with Spring. Sign-in with several factors, recovery and blocking are hard to get right.

> For a page in the browser with JavaScript, the safe setup is a **backend for frontend**: a small Spring application does `oauth2Login`, keeps the tokens in the session and passes API calls on with the token. The browser never holds a token.

### Exercise

A colleague builds an API that checks the ID token of the sign-in provider in the `Authorization` header, "because it contains the mail address". What is wrong, and what should the API check?

### Solution

The ID token is made for the client. Its audience is the client id, and it says only that somebody signed in, not what this client may do at your API. An API that takes it would also take ID tokens that were issued to other applications of the provider, if it does not check the audience. The API should demand an access token whose audience is the API itself, and check its scopes. If it needs the mail address, that can be a claim in the access token or a call to the user info endpoint.

### Key points

- OAuth 2 gives rights to applications. OpenID Connect adds the sign-in of people.
- ID token for the client, access token for the API.
- Authorization code with PKCE for people, client credentials for services.
- Identify users by issuer and `sub`, not by mail address.
- `oauth2Login` makes a session, `oauth2ResourceServer` checks tokens on each request.

### Questions

Question: What is the difference between OAuth 2 and OpenID Connect?
Answer: OAuth 2 is about delegated rights: a client gets an access token for certain scopes. It says nothing standard about who the user is. OpenID Connect is a layer on top that adds the ID token and a user info endpoint, so it is the right one for sign-in.

Question: What does PKCE protect against?
Answer: Against a stolen authorization code. The client sends the hash of a random value at the start and the value itself when it exchanges the code. Someone who only caught the code cannot show the value, so the server refuses. It works without a client secret.

Question: When do you use oauth2Login and when oauth2ResourceServer?
Answer: oauth2Login is for an application with pages: it sends the user to the provider and then keeps a session. oauth2ResourceServer is for an API: it expects an access token on each request, checks it and keeps no session. One application can have both in separate filter chains.

Question: A batch job must call another service. Which flow do you use?
Answer: Client credentials. There is no user, so the job authenticates with its own id and secret, or better a key, and gets a token with only the scopes it needs. The token is cached until shortly before it expires.
