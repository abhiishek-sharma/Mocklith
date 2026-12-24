---
title: Web requests
level: intermediate
---

## Forms, validation and safe output
A visitor fills in a form and presses a button. The browser sends the fields to your script, your script checks them, stores something and answers with a page. This cycle is the heart of most PHP work, and nearly every beginner mistake in web security happens inside it.

### What a request contains

PHP fills some arrays before your code starts. They can be used everywhere, so they are called **superglobals**.

| Name | Content |
|---|---|
| `$_GET` | values from the address, after `?` |
| `$_POST` | fields of a form sent with POST |
| `$_FILES` | uploaded files |
| `$_COOKIE` | cookies from the browser |
| `$_SESSION` | data that you keep for this visitor |
| `$_SERVER` | method, address, headers, IP address |
| `$_ENV` | environment variables, if this is switched on |

Use GET for reading, such as a search, because the address can be saved and shared. Use POST for changes. A GET request must never change data, since browsers, search engines and previews open addresses on their own.

Everything in `$_GET`, `$_POST`, `$_COOKIE` and most of `$_SERVER` comes from the visitor. A visitor can send any value and any field, not only those that your form shows. So a check in the browser is a help for honest users. The check on the server is the one that counts.

### Validate the input

```php
<?php
declare(strict_types=1);

function validate(array $input): array
{
    $errors = [];
    $name = trim((string) ($input["name"] ?? ""));
    if ($name === "" || mb_strlen($name) > 80) {
        $errors["name"] = "Enter a name of up to 80 characters.";
    }
    $email = filter_var($input["email"] ?? "", FILTER_VALIDATE_EMAIL);
    if ($email === false) {
        $errors["email"] = "Enter a valid email address.";
    }
    $guests = filter_var($input["guests"] ?? null, FILTER_VALIDATE_INT, [
        "options" => ["min_range" => 1, "max_range" => 8],
    ]);
    if ($guests === false) {
        $errors["guests"] = "Choose 1 to 8 guests.";
    }
    return [$errors, compact("name", "email", "guests")];
}

[$errors, $data] = validate(["name" => " Mina ", "email" => "x", "guests" => "3"]);
echo json_encode($errors), "\n";
echo $data["name"], " ", $data["guests"] + 1, "\n";
```

Output:
```text
{"email":"Enter a valid email address."}
Mina 4
```

The function reads each field with a default, because a field may be missing. It returns clean values with real types and a message per field. `filter_var` gives the value, or `false` if it does not fit. `compact` builds an array from the variables with these names.

> A field named `name[]` or `name[x]` arrives as an array. Code that expects text then fails with a `TypeError` or a warning. Check with `is_string` before you use the value if your page may meet curious visitors, and it will.

### Redirect after a POST

After a successful POST, do not print a page. Send a redirect to a page that shows the result:

```php
<?php
if ($_SERVER["REQUEST_METHOD"] === "POST") {
    [$errors, $data] = validate($_POST);
    if ($errors === []) {
        saveBooking($data);
        header("Location: /bookings/thanks", response_code: 303);
        exit;
    }
    http_response_code(422);
}
require __DIR__ . "/form.php";
```

Without the redirect, pressing reload sends the form again and makes a second booking. The status 303 tells the browser to load the new address with GET. `exit` matters: `header` only sets a header, and the script would go on running. If there are errors, the form is shown again with the messages and with the values that the visitor typed.

### Escape the output

A comment may contain `<script>`. If you print it into the page as it is, the browser runs it for every visitor. This attack is **cross-site scripting**, or XSS. The attacker's code can then act as the visitor. The defense is to escape every value at the moment when you print it into HTML:

```php
<?php
function e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, "UTF-8");
}

$comment = '<b onclick="steal()">Asha & Ben</b>';
echo "<p>", e($comment), "</p>\n";
echo '<input name="q" value="', e('" autofocus x="'), '">', "\n";
```

Output:
```text
<p>&lt;b onclick=&quot;steal()&quot;&gt;Asha &amp; Ben&lt;/b&gt;</p>
<input name="q" value="&quot; autofocus x=&quot;">
```

Now the browser shows the text and does not read it as tags. Store the original text and escape on output, because the right form depends on the place:

| Where the value goes | What to use |
|---|---|
| HTML text and quoted attributes | `htmlspecialchars` |
| a value in an address | `rawurlencode` or `http_build_query` |
| data for JavaScript in a page | `json_encode` with `JSON_HEX_TAG \| JSON_HEX_AMP` |
| an address in `href` | also check that it starts with `https://` |

Template engines such as Twig and Blade escape for HTML on their own. Look twice at every place that switches this off.

### Exercise

Write `searchLink(string $term, int $page): string` that returns a link to `/search` with the parameters `q` and `page` and the term as text. Both the address and the text must be safe. Test it with the term `tea & <milk>` and page 2.

### Solution

```php
<?php
function searchLink(string $term, int $page): string
{
    $url = "/search?" . http_build_query(["q" => $term, "page" => $page]);
    $e = fn (string $text): string => htmlspecialchars($text, ENT_QUOTES);
    return '<a href="' . $e($url) . '">' . $e($term) . "</a>";
}

echo searchLink("tea & <milk>", 2), "\n";
```

Output:
```text
<a href="/search?q=tea+%26+%3Cmilk%3E&amp;page=2">tea &amp; &lt;milk&gt;</a>
```

`http_build_query` makes the value safe inside the address. Then the whole address is escaped again for the HTML attribute, which turns the `&` between the parameters into `&amp;`.

### Key points

- Everything from the browser can be wrong or hostile, so validate on the server.
- After a successful POST, redirect with 303 and call `exit`.
- Escape on output, with the method that fits the place where the value goes.
- GET reads, and POST changes.

### Questions

Question: Why escape a comment when you print it instead of when you save it?
Answer: The right escaping depends on where the value is used, and HTML, URLs and JavaScript need different kinds. Store the original text and escape it for its target at the moment of output.

Question: Why redirect after a successful form POST?
Answer: The page that the browser shows would otherwise be the result of the POST, and a reload would send the form again and repeat the action. After a 303 redirect the browser has loaded the result with GET, and reloading is harmless.

Question: Why do you need exit after header("Location: ...")?
Answer: header only adds a header to the answer. The script continues, so later code may still change data or print a page that the visitor should not get. exit stops it.

Question: Is validation with HTML attributes such as required enough?
Answer: No. It helps honest users, but anyone can send a request without your form. The server must check every field again.

## Cookies, sessions and login
HTTP has no memory. Each request stands alone, and the server does not know that two of them came from the same person. A login needs that memory, and so does a cart. Cookies and sessions provide it.

### Cookies

A **cookie** is a small text that your server asks the browser to keep. The browser sends it back with every later request to the same site.

```php
<?php
setcookie("theme", "dark", [
    "expires" => time() + 60 * 60 * 24 * 30,
    "path" => "/",
    "secure" => true,
    "httponly" => true,
    "samesite" => "Lax",
]);
$theme = $_COOKIE["theme"] ?? "light";
```

- `secure` sends it only over HTTPS.
- `httponly` hides it from JavaScript, so injected code cannot read it.
- `samesite` controls whether it is sent when another site starts the request. `Lax` sends it when a visitor follows a link to you, but not with a POST form on another site.

The visitor can read and change a cookie, so never store a role or a price in it.

### Sessions

With a **session**, the data stays on the server, and the cookie holds only a long random id. `session_start()` reads the id from the cookie, or creates one, and loads the data into `$_SESSION`. At the end of the request PHP saves it.

```php
<?php
session_start([
    "cookie_secure" => true,
    "cookie_httponly" => true,
    "cookie_samesite" => "Lax",
    "use_strict_mode" => true,
]);
$_SESSION["cart"][] = "sku-7";
echo count($_SESSION["cart"]);
```

Both `session_start` and `setcookie` send headers, so they must run before any output. If you see "headers already sent", something was printed earlier. Often it is an empty line before `<?php` or a warning.

By default, sessions are files on the server's disk. PHP also **locks** the session of a visitor until the request ends. So two requests of the same visitor run one after the other, and a page that sends five requests feels slow. Call `session_write_close()` as soon as you have finished writing. With several web servers, keep sessions in a shared place such as Redis or a database, or the visitor is logged out whenever another server answers.

### Store passwords

Never store a password itself. Store a **hash**, a value that is easy to compute from the password and practically impossible to turn back. `password_hash` picks a slow algorithm and adds a random part, the **salt**, so equal passwords get different hashes.

```php
<?php
$hash = password_hash("correct horse", PASSWORD_DEFAULT);

var_dump(password_verify("correct horse", $hash));
var_dump(password_verify("wrong", $hash));
var_dump($hash === password_hash("correct horse", PASSWORD_DEFAULT));
var_dump(password_needs_rehash($hash, PASSWORD_DEFAULT));
```

Output:
```text
bool(true)
bool(false)
bool(false)
bool(false)
```

The hash contains the algorithm, its cost and the salt, so one column of up to 255 characters is enough. `password_needs_rehash` tells you after a login that the settings have become stronger, and then you save a new hash. Fast functions such as `md5` and `sha256` are wrong here, because an attacker with a stolen table can try billions of guesses per second.

### A login, step by step

```php
<?php
function login(UserRepository $users, string $email, string $password): bool
{
    $user = $users->findByEmail($email);
    $hash = $user?->passwordHash ?? DUMMY_HASH;
    if (!password_verify($password, $hash) || $user === null) {
        return false;
    }
    session_regenerate_id(true);
    $_SESSION["user_id"] = $user->id;
    return true;
}

function logout(): void
{
    $_SESSION = [];
    setcookie(session_name(), "", ["expires" => 1, "path" => "/"]);
    session_destroy();
}
```

`DUMMY_HASH` is the hash of some unused password. Checking against it makes an unknown email take as long as a wrong password, so an attacker cannot find out which addresses have accounts. For the same reason, show one message for both cases. Also limit the number of attempts per account and per address.

`session_regenerate_id(true)` gives the visitor a new id after login. Without it, an attacker who planted a known id before the login would be logged in too. This attack is called **session fixation**.

### Protect forms from other sites

A logged-in visitor opens a hostile page. That page sends a hidden form to your site, and the browser may add the visitor's cookie. This is **cross-site request forgery**, or CSRF. `SameSite=Lax` stops the common case. Add a token as well:

```php
<?php
$_SESSION["csrf"] ??= bin2hex(random_bytes(32));

function checkCsrf(): void
{
    $sent = $_POST["csrf"] ?? null;
    if (!is_string($sent) || !hash_equals($_SESSION["csrf"], $sent)) {
        http_response_code(403);
        exit("The form has expired.");
    }
}
```

Every form carries the token in a hidden field, and every POST is checked. The hostile page cannot read your pages, so it does not know the token. `hash_equals` compares in the same time whether the start fits or not, so timing gives nothing away.

### Exercise

A site keeps `role=admin` in a cookie, stores passwords with `md5`, and keeps the same session id after login. Name the danger of each and the fix.

### Solution

- The visitor can edit the cookie and become an admin. Keep only the user id in the session, and read the role from the database on the server.
- `md5` is fast and has no salt here, so a stolen table is cracked quickly. Use `password_hash` and `password_verify`, and replace old hashes at the next login.
- A session id planted before login stays valid after it. Call `session_regenerate_id(true)` when the login succeeds.

### Key points

- A cookie lives in the browser and can be changed there. Session data lives on the server.
- Set `Secure`, `HttpOnly` and `SameSite` on the session cookie.
- Use `password_hash` and `password_verify`, and never `md5` or `sha1`.
- Change the session id after login, and use a CSRF token in forms.
- The session is locked during a request, so close it early.

### Questions

Question: What is the difference between a cookie and a session?
Answer: A cookie is data that the browser stores and sends with each request, so the visitor can read and change it. A session keeps the data on the server and gives the browser only a random id in a cookie.

Question: Why is sha256 a bad choice for passwords?
Answer: It is made to be fast, so an attacker with a stolen table can try huge numbers of guesses per second. password_hash uses a deliberately slow algorithm and a random salt for each password.

Question: What does "headers already sent" mean?
Answer: Headers must go out before the body. Some output, such as a space before the opening tag, an echo or a warning, was sent before a call to header, setcookie or session_start. Find the first output, which the message names with file and line.

Question: A page sends several AJAX requests, and they run one after the other. Why?
Answer: PHP's default session storage locks the session of the visitor until the request ends, so requests with the same session wait. Call session_write_close as soon as the session data is no longer changed.

## JSON APIs, uploads and calling other services
Not every client is a browser with a form. Mobile apps and JavaScript send JSON and expect JSON back. Your own code also calls other services. Both use HTTP, and PHP has all the parts built in.

### Read and write JSON

`$_POST` is filled only for form data. A JSON body must be read from `php://input`, a stream with the raw body.

```php
<?php
declare(strict_types=1);

function respond(int $status, array $data): never
{
    http_response_code($status);
    header("Content-Type: application/json");
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $body = json_decode(
        file_get_contents("php://input"),
        associative: true,
        flags: JSON_THROW_ON_ERROR,
    );
} catch (JsonException) {
    respond(400, ["error" => "The body is not valid JSON"]);
}
if (!is_string($body["title"] ?? null)) {
    respond(422, ["error" => "title is required"]);
}
respond(201, ["id" => 7, "title" => $body["title"]]);
```

- `associative: true` gives arrays. Without it you get `stdClass` objects.
- `JSON_THROW_ON_ERROR` makes both functions throw. Without it, `json_decode` returns null for broken JSON, and null is also a valid JSON value.
- `never` says that `respond` does not return.

Choose status codes with care, because clients act on them:

| Code | Use it for |
|---|---|
| 200, 201, 204 | fine, created, fine without a body |
| 400, 422 | broken request, valid format with wrong values |
| 401, 403 | not logged in, not allowed |
| 404, 405 | does not exist, wrong method |
| 409, 429 | conflict with the current state, too many requests |
| 500, 503 | bug on the server, not available now |

Classes can say how they turn into JSON by implementing `JsonSerializable`:

```php
<?php
final class Task implements JsonSerializable
{
    public function __construct(
        private int $id,
        private string $title,
        private string $internalNote,
    ) {}

    public function jsonSerialize(): array
    {
        return ["id" => $this->id, "title" => $this->title];
    }
}

echo json_encode([new Task(1, "Call Omar", "secret")]), "\n";
```

Output:
```text
[{"id":1,"title":"Call Omar"}]
```

Listing the fields on purpose prevents a new private column from leaking into the answer.

### File uploads

A form with `enctype="multipart/form-data"` fills `$_FILES`. PHP stores the file under a temporary name and deletes it at the end of the request, so you must move it.

```php
<?php
function storeImage(array $file, string $folder): string
{
    if (($file["error"] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new RuntimeException("Upload failed");
    }
    if ($file["size"] > 2_000_000) {
        throw new RuntimeException("The file is too large");
    }
    $type = (new finfo(FILEINFO_MIME_TYPE))->file($file["tmp_name"]);
    $extension = match ($type) {
        "image/jpeg" => "jpg",
        "image/png" => "png",
        default => throw new RuntimeException("Only JPEG and PNG"),
    };
    $name = bin2hex(random_bytes(16)) . "." . $extension;
    if (!move_uploaded_file($file["tmp_name"], "$folder/$name")) {
        throw new RuntimeException("Could not store the file");
    }
    return $name;
}
```

Never trust `$file["name"]` or `$file["type"]`, because the browser sends them. A file called `photo.php` in a public folder would run as code. So look at the content for the type, choose your own name and extension, and store uploads outside the public folder or in a separate storage service. The settings `upload_max_filesize` and `post_max_size` limit the size. If the whole body is larger than `post_max_size`, `$_POST` and `$_FILES` are simply empty.

### Call another service

The `curl` extension sends requests. Always set timeouts. Without them, a slow service can hold your worker for a very long time.

```php
<?php
function getJson(string $url): array
{
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_HTTPHEADER => ["Accept: application/json"],
    ]);
    $body = curl_exec($curl);
    if ($body === false) {
        throw new RuntimeException("Request failed: " . curl_error($curl));
    }
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($status >= 400) {
        throw new RuntimeException("Service answered $status");
    }
    return json_decode($body, true, flags: JSON_THROW_ON_ERROR);
}
```

An answer with status 500 is not a curl error, so check the status yourself. Most projects use a client library such as Guzzle or the Symfony HTTP client. They wrap the same ideas and are easier to replace in tests.

### Exercise

A client says: "I send JSON with a POST, and `$_POST` is empty." Explain why, and write the two lines that read a field `email` from the body with an empty string as default.

### Solution

PHP fills `$_POST` only for the two form formats, not for `application/json`. Read the raw body:

```php
<?php
$body = json_decode(file_get_contents("php://input"), true);
$email = $body["email"] ?? "";
```

The `??` also covers a broken body, where `$body` is null. Real code should answer 400 in that case.

### Key points

- A JSON body is read from `php://input`, not from `$_POST`.
- Use `JSON_THROW_ON_ERROR`, and choose the fields that you send on purpose.
- Check uploads by content, give them your own names and keep them out of the public folder.
- Every outgoing request needs a timeout and a check of the status.

### Questions

Question: Why is $_POST empty for a JSON request?
Answer: PHP parses the body into $_POST only for the content types of HTML forms. For JSON you read the raw body from php://input and decode it yourself.

Question: What are the main dangers of a file upload, and how do you deal with them?
Answer: A file with a script extension in a public folder can be run, and the name and type from the browser can be false. Check the size and the real type from the content, choose a random name with a fixed extension, and store files where the server does not run code.

Question: What is the difference between status 401 and 403?
Answer: 401 means that the server does not know who you are, so logging in may help. 403 means that it knows you, or does not need to, and you are not allowed to do this.

Question: Why does every call to another service need a timeout?
Answer: A PHP worker handles one request at a time. If a service hangs and there is no timeout, workers wait for it until none is free, and then your whole site stops answering, although nothing is wrong with your own code.
