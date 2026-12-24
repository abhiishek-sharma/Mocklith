---
title: Configuration and auto-configuration
level: basic
---

## Properties, profiles and the order of sources
The same program runs on your laptop, on a test server and in production. The database address and the password differ, but the built file must be the same one that was tested. So settings live outside the code. Boot collects them from many places into one object, the **environment**, and your code reads from there.

The usual place is a file in `src/main/resources`. Two formats mean the same. Use one of them in a project, not both.

```properties
server.port=9090
shop.mail.from=orders@example.com
shop.mail.retries=3
```

```yaml
server:
  port: 9090
shop:
  mail:
    from: orders@example.com
    retries: 3
```

YAML avoids repeating the prefix, but the spaces at the start of a line have meaning, and a tab is an error. A value such as `on` or `012` can be read as something other than text, so put quotes around text that looks like a number or a switch.

### Which source wins

One key can be set in several places. Later rows in this table win over earlier ones.

| Source | Typical use |
|---|---|
| Defaults in code | rarely needed |
| `application.yml` inside the jar | defaults for everyone |
| `application-prod.yml` inside the jar | values for one profile |
| `application.yml` next to the jar, or in `config/` | values of this machine |
| Environment variables | containers and secrets |
| Java system properties, `-Dserver.port=1` | single starts |
| Command line, `--server.port=1` | single starts |

Files for a profile win over the plain file in the same place. Files outside the jar win over those inside. In tests, properties on the test class win over all of these.

An environment variable cannot contain dots or dashes. Boot therefore accepts another spelling: replace dots by underscores, remove dashes and use capital letters. `shop.mail.from` becomes `SHOP_MAIL_FROM`, and `spring.datasource.url` becomes `SPRING_DATASOURCE_URL`. A dash disappears: `shop.max-items` becomes `SHOP_MAXITEMS`.

```bash
SHOP_MAIL_RETRIES=5 java -jar shop.jar --server.port=8081
```

This start uses 5 retries and port 8081, whatever the file says.

### Placeholders and single values

A value can use another one: `shop.mail.subject=News from ${shop.name:our shop}`. The part after the colon is the default if the key is missing. In code, `@Value` reads one key:

```java
@Component
class Footer {
    private final String shopName;

    Footer(@Value("${shop.name:our shop}") String shopName) {
        this.shopName = shopName;
    }
}
```

Without a default, a missing key stops the start with `Could not resolve placeholder`. Use `@Value` for one or two values. For a group, the next lesson shows a better way.

### Profiles

A **profile** is a name for a situation, such as `dev` or `prod`. It switches on a file, `application-dev.yml`, and it can switch beans:

```java
@Component
@Profile("dev")
class FakeMailSender implements MailSender {
    public void send(String to, String text) {
        LoggerFactory.getLogger(getClass()).info("mail to {}: {}", to, text);
    }
}

@Component
@Profile("!dev")
class SmtpMailSender implements MailSender { /* ... */ }
```

`!dev` means that the profile is not active. Set profiles from outside: `SPRING_PROFILES_ACTIVE=dev`, or `--spring.profiles.active=dev`. Several names are separated by commas, and the last one wins when both set a key.

Every profile is one more version of your program that somebody has to test. Two or three are enough. Do not make one per customer or per server; that is what plain settings are for. And think about what happens when nobody sets a profile. The default should be the safe choice, so that a forgotten variable never switches on test users in production.

A YAML file can hold several documents, separated by `---`. A document with `spring.config.activate.on-profile: prod` counts only for that profile. This keeps small differences in one file.

### Secrets

Never commit a password, a token or a key, not even in a file for development. The history of a repository keeps it forever. Pass secrets as environment variables or as files. A line such as `spring.config.import=optional:configtree:/run/secrets/` reads each file in a folder as a property with the name of the file, which fits how container platforms hand out secrets. Files have one advantage over variables: they do not show up in lists of a process's environment or in crash reports.

> When a value is not what you expect, ask the running program. The Actuator endpoint `env` shows each key, its value and which source it came from. Keep that endpoint closed to the public.

### Exercise

`application.yml` in the jar says `server.port: 8080`. `application-prod.yml` says `8443`. The program starts with profile `prod` and the environment variable `SERVER_PORT=9000`. Which port is used? Which one without the variable, and which without variable and profile?

### Solution

9000, because environment variables win over every file. Without the variable, 8443, since the profile file wins over the plain one. Without both, 8080.

### Key points

- One built file for all environments, and settings from outside.
- Command line beats environment variables, which beat files. Profile files beat plain files.
- `shop.max-items` as an environment variable is `SHOP_MAXITEMS`.
- A profile switches files and beans. Keep the number small and the default safe.
- Secrets never go into the repository.

### Questions

Question: The property file sets a value, but the application uses another one. How do you explain it?
Answer: Another source with higher priority sets the same key: a file for the active profile, a file outside the jar, an environment variable, a system property or a command line argument. The env endpoint of Actuator shows which source won.

Question: What is a Spring profile, and what is a bad use of it?
Answer: A profile is a named group of settings and beans that you switch on from outside, for example dev or prod. It is a bad idea to make a profile for each server or customer, because each is another variant to test. Use plain settings for values that only differ.

Question: How do you pass a database password to a Boot application?
Answer: From outside, as an environment variable or a file that the platform mounts from its secret store, for example with a configtree import. It must not be in the repository or in the image, since both are copied and kept.

Question: Which environment variable sets spring.datasource.url?
Answer: SPRING_DATASOURCE_URL. Boot maps names loosely: dots become underscores, dashes are removed and letters become capitals. So the same key can be set in a file or in the environment.

## Typed and validated settings
Reading keys one by one with `@Value` spreads their names over the code. A typing error in a key is found late, and nobody sees which settings exist. It is better to bind a whole group to one class.

```java
@Validated
@ConfigurationProperties("shop.payments")
record PaymentSettings(
        @NotNull URI baseUrl,
        @NotBlank String apiKey,
        @DefaultValue("2s") Duration timeout,
        @Min(0) @Max(5) @DefaultValue("2") int retries,
        @DefaultValue Refund refund) {

    record Refund(@DefaultValue("30") int days,
                  @DefaultValue("true") boolean allowed) {
    }
}
```

```yaml
shop:
  payments:
    base-url: https://pay.example.com
    api-key: ${PAYMENTS_API_KEY}
    timeout: 800ms
    refund:
      days: 14
```

Boot takes the keys below `shop.payments` and fills the record. The names match loosely, so `base-url`, `baseUrl` and `BASE_URL` all reach `baseUrl`. Write keys in files with small letters and dashes. The inner record holds the inner group.

A class like this must be made known. Put `@ConfigurationPropertiesScan` on the main class, and all of them are found. Then inject it like any other bean:

```java
@Service
class PaymentClient {
    private final PaymentSettings settings;

    PaymentClient(PaymentSettings settings) {
        this.settings = settings;
    }
}
```

### Types that Boot understands

| Java type | Example in the file |
|---|---|
| `int`, `boolean`, `enum` | `3`, `true`, `strict` |
| `Duration` | `500ms`, `2s`, `5m`, `1h` |
| `DataSize` | `10MB`, `512KB` |
| `URI`, `Path` | `https://example.com`, `/data/in` |
| `List<String>` | `red,blue` or a YAML list |
| `Map<String, Integer>` | nested keys |

Use `Duration` instead of a number. With `timeout: 2` nobody knows whether it means seconds or milliseconds, and such mistakes have stopped real systems. Without a unit, a `Duration` counts milliseconds.

### Failing at the start

`@Validated` checks the rules on the fields when the program starts. You need the validation starter for that. A missing key gives a clear report:

```text
Binding to target com.example.shop.PaymentSettings failed:

    Property: shop.payments.baseUrl
    Value: "null"
    Reason: must not be null
```

Without the check, the program starts, and the first customer who pays finds the mistake. Give a default to a setting only if the default is right in production. A default for a password or an address hides that somebody forgot to set it.

Rules that involve two fields go into the compact constructor of the record:

```java
record Window(LocalTime open, LocalTime close) {
    Window {
        if (!open.isBefore(close)) {
            throw new IllegalArgumentException("open must be before close");
        }
    }
}
```

For rules inside a nested group, put `@Valid` on the component that holds it, or the annotations in the inner record are not checked in every case.

### Help in the editor

Add the dependency `spring-boot-configuration-processor`. During compilation it writes a small description of your settings, and editors then complete the keys and show the text that you wrote as Javadoc.

### Testing the binding

You can test settings without a full application:

```java
@Test
void rejectsTooManyRetries() {
    new ApplicationContextRunner()
        .withUserConfiguration(SettingsConfig.class)
        .withPropertyValues(
            "shop.payments.base-url=https://pay.example.com",
            "shop.payments.api-key=test",
            "shop.payments.retries=9")
        .run(context -> assertThat(context).hasFailed());
}
```

`SettingsConfig` is a small configuration class with `@EnableConfigurationProperties(PaymentSettings.class)`, the other way to register one class of settings. `ApplicationContextRunner` starts a tiny container with only that.

### What to make a setting

Make something a setting if it differs between environments, or if the people who run the program must change it without a new version: addresses, limits, timeouts, pool sizes. Do not make a setting out of a business rule that never changes, because each switch doubles the number of behaviors to test. Changing a setting normally needs a restart, which is simple and safe. If you need to switch something at run time, store it in the database and treat it as data.

> A record that holds a password prints it in its `toString`. Do not log the settings object, or override `toString` for such records.

### Exercise

Write a settings record for a file import: a folder (required), how often to look (default one minute), the largest allowed file (default 10 MB), and a list of allowed endings that must not be empty. The prefix is `shop.import`.

### Solution

```java
@Validated
@ConfigurationProperties("shop.import")
record ImportSettings(
        @NotNull Path folder,
        @DefaultValue("1m") Duration interval,
        @DefaultValue("10MB") DataSize maxSize,
        @NotEmpty List<String> endings) {
}
```

In the environment, the folder is `SHOP_IMPORT_FOLDER`, and the first ending is `SHOP_IMPORT_ENDINGS_0`. `folder` and `endings` have no default on purpose, so a forgotten value stops the start.

### Key points

- Bind a group of settings to one record with `@ConfigurationProperties`.
- Add `@Validated`, so that a wrong value stops the start and not the first request.
- Use `Duration` and `DataSize`, never bare numbers with a hidden unit.
- Do not give a default to something that must be set, such as a key or an address.

### Questions

Question: Why is @ConfigurationProperties better than several @Value annotations?
Answer: All settings of one topic are in one typed class with names, defaults and rules. Values are checked at startup, editors can complete the keys, and tests can create the object by hand. With @Value the keys are spread over the code as text.

Question: A setting is missing in production, and the first customer finds out. How do you prevent this?
Answer: Bind it to a validated settings class with @NotNull or @NotBlank and give it no default. Then the application refuses to start and names the missing property, so the deployment fails and the old version keeps running.

Question: Why should a timeout be a Duration and not an int?
Answer: An int does not tell its unit, so one person means seconds and another milliseconds. Duration makes the unit part of the value, such as 800ms or 2s, in the file and in the code.

Question: What should not become a setting?
Answer: A rule that is the same everywhere and never changes without a new version. Each switch creates more combinations to test. Settings are for things that differ between environments or that operators must change.

## How auto-configuration works inside
You add the JPA starter and a database address, and a connection pool, a transaction manager and working repositories appear. Nobody wrote those beans in your project. Knowing where they come from turns magic into a tool, and interviewers like to ask.

### A list and many conditions

Auto-configuration is a set of normal `@Configuration` classes inside the Boot jars. Each jar that takes part contains a text file with the names of its classes:

```text
META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

`@EnableAutoConfiguration` reads these files from all jars. There are far more classes than you need, so each one carries **conditions**. A class or method counts only if its conditions are true.

| Condition | True when |
|---|---|
| `@ConditionalOnClass` | a class is on the class path |
| `@ConditionalOnMissingBean` | nobody has defined such a bean yet |
| `@ConditionalOnBean` | such a bean exists |
| `@ConditionalOnProperty` | a setting has a certain value |
| `@ConditionalOnWebApplication` | the program is a web application |

A simplified example shows how they work together:

```java
@AutoConfiguration
@ConditionalOnClass(SmsClient.class)
@EnableConfigurationProperties(SmsSettings.class)
public class SmsAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    @ConditionalOnProperty("sms.api-key")
    SmsClient smsClient(SmsSettings settings) {
        return new SmsClient(settings.apiKey(), settings.timeout());
    }
}
```

Read it as sentences. If the SMS library is present, look at this class. If the key is set and nobody made an `SmsClient`, make one from the settings.

### Why your bean wins

`@ConditionalOnMissingBean` only works if your beans are known first. Boot takes care of that: it processes your own classes, and after them the automatic ones. So if you define an `SmsClient`, the automatic one stays away. This is called **backing off**.

It has a side effect. When you define a large bean yourself, you lose everything that Boot would have set on it. If you write your own `ObjectMapper` or `JsonMapper` bean, settings below `spring.jackson` no longer reach it. For many beans there is a softer way, a **customizer**. It gets the builder that Boot has prepared, and you change one thing. This one adds a header to every HTTP client that Boot prepares:

```java
@Bean
RestClientCustomizer sendOurName() {
    return builder -> builder.defaultHeader("User-Agent", "shop-service");
}
```

Prefer this order: first a property, then a customizer, and your own bean only when nothing else works.

### Seeing the decisions

Start with `--debug` or set `debug=true`. Boot prints the **condition evaluation report**:

```text
Positive matches:
-----------------
   DataSourceAutoConfiguration matched:
      - @ConditionalOnClass found required classes ...

Negative matches:
-----------------
   SmsAutoConfiguration:
      Did not match:
         - @ConditionalOnProperty (sms.api-key) did not find property
```

When a bean that you expect is missing, search for its name in this report. The negative matches tell you which condition failed.

To switch a part off, use `spring.autoconfigure.exclude` with the full class name, or `@SpringBootApplication(exclude = ...)`. This is rarely needed. A usual reason is a library that is on the class path only for some helper class but makes Boot look for a database.

### Making your own starter

If ten services in your company need the same setup, write it once as an auto-configuration:

1. Make a library with a class like `SmsAutoConfiguration`, and give every bean `@ConditionalOnMissingBean`.
2. Write the full class name into the `AutoConfiguration.imports` file.
3. Put the settings into a `@ConfigurationProperties` class with your own prefix.
4. Publish it. By convention a third party starter is called `sms-spring-boot-starter`, with your name first. Names that start with `spring-boot` are for the Spring project.

Do not let the component scan find such classes. They belong in the file, because the scan would process them too early, before the beans of the application, and the conditions would give wrong answers.

Test each condition with `ApplicationContextRunner`: with the key, without it, and with a bean that the user made.

```java
@Test
void userBeanWins() {
    new ApplicationContextRunner()
        .withConfiguration(AutoConfigurations.of(SmsAutoConfiguration.class))
        .withPropertyValues("sms.api-key=k")
        .withBean(SmsClient.class, () -> new FakeSmsClient())
        .run(context -> assertThat(context)
            .getBean(SmsClient.class).isInstanceOf(FakeSmsClient.class));
}
```

> Conditions are checked at startup, not at each call. Changing a property later does not make a bean appear.

### Exercise

You added a library that contains `SmsClient`, but injecting it fails with "a bean of type SmsClient could not be found". The auto-configuration is the one from this lesson. List the causes to check, in order.

### Solution

First, look at the report from `--debug`. If the class is not in it at all, the `imports` file is missing or has a wrong name. If it is a negative match, the text names the cause: the property `sms.api-key` is not set, or is set under another name or profile. If `SmsClient` is found but the bean is still missing, check for an exclude in the settings.

### Key points

- Auto-configuration is a list of configuration classes with conditions, read from files in the jars.
- Your beans are processed first, so `@ConditionalOnMissingBean` lets them win.
- Change behavior with a property first, then a customizer, then your own bean.
- `--debug` shows what matched, what did not, and why.

### Questions

Question: How does Spring Boot decide which beans to create for you?
Answer: It reads the names of auto-configuration classes from a file in each jar. Every class and bean method carries conditions about the class path, the settings and existing beans. Only those whose conditions are true create beans.

Question: How do you replace a bean that Boot configures?
Answer: Define a bean of the same type. The automatic one is marked with ConditionalOnMissingBean and backs off, because user beans are processed first. Often a property or a customizer is better, since your own bean loses the other settings of Boot.

Question: A bean that you expected from a starter is missing. How do you find out why?
Answer: Start with --debug and read the condition evaluation report. The negative matches show the class and the condition that failed, for example a missing class or property. If the class is not listed at all, the starter is not on the class path or is excluded.

Question: When would you write your own starter?
Answer: When several services need the same setup, such as a client with settings, logging and health checks. The starter holds an auto-configuration with conditions, so each service adds one dependency and can still override every bean. For one service, a normal configuration class is enough.
