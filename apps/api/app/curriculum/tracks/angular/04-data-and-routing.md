---
title: Server data and routing
level: intermediate
---

## HttpClient and interceptors
Most screens show data from a server. The browser has `fetch`, but an app needs more around it: JSON in both directions, clear errors, a sign-in token on each request, a way to test without a server. Angular's `HttpClient` gives you this in one service.

### A data service

```typescript
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class OrderApi {
  private readonly http = inject(HttpClient);

  list(page: number) {
    return this.http.get<Order[]>('/api/orders', { params: { page } });
  }

  create(order: NewOrder) {
    return this.http.post<Order>('/api/orders', order);
  }

  remove(id: number) {
    return this.http.delete<void>(`/api/orders/${id}`);
  }
}
```

There is a method for each kind of request: `get`, `post`, `put`, `patch`, `delete`. The body is turned into JSON, and a JSON answer is parsed for you. Values in `params` are encoded and added to the address, so `page` becomes `?page=2`. Do not join user text into an address by hand.

Each method returns an **Observable** that is cold. Nothing is sent until someone subscribes. `this.api.remove(5);` alone does nothing.

`get<Order[]>` is a promise that you make to TypeScript, not a check. If the server sends something else, the program finds out later, in a strange place. For data from sources that you do not control, check the shape with a schema library when it arrives.

Keep requests in such API services and not in components. Then an address is written once, and a component is easy to test.

### Options for special cases

| Option | Result |
|---|---|
| `headers: { 'X-Trace': id }` | extra headers |
| `observe: 'response'` | the full `HttpResponse` with status and headers |
| `responseType: 'text'` | plain text instead of JSON |
| `responseType: 'blob'` | a file |
| `withCredentials: true` | sends cookies to another origin |

Request objects cannot be changed after they were made. To change one, make a copy with `clone`.

### Setup

Since version 21, `HttpClient` is available without any setup. You write `provideHttpClient(...)` in `app.config.ts` to add features. In older versions this line is required, and without it you get "No provider for HttpClient". Even older apps import `HttpClientModule`.

### Interceptors

An **interceptor** is a function through which every request and every answer passes. It is the place for things that all requests need.

```typescript
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const isOurs = req.url.startsWith('/api/');
  const request =
    token && isOurs
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401) auth.signOut();
      return throwError(() => err);
    }),
  );
};
```

```typescript
provideHttpClient(withInterceptors([authInterceptor, logInterceptor]))
```

- `next(request)` passes the request on and returns the stream of the answer, so you can use operators on it.
- Requests go through the list from left to right. Answers come back from right to left.
- The check `isOurs` matters. Without it, your token goes to every server that the app calls, also to foreign ones.
- The error is thrown again, so that the caller still knows about it.

Good uses are tokens, a trace id, logging, a loading counter and a common reaction to errors. An interceptor should not contain rules for one single request. If one request needs special treatment, pass a flag with `HttpContext` and read it in the interceptor.

Older code uses classes with an `intercept` method and the token `HTTP_INTERCEPTORS`.

### Errors

Every answer with a status outside 200 to 299 arrives as an error of the type `HttpErrorResponse`. So does a failed connection. `status` tells them apart: 0 means that no answer came at all, for example without internet or when the browser blocked the call because of CORS. `error` holds the body that the server sent.

```typescript
function messageFor(status: number): string {
  if (status === 0) return 'You seem to be offline.';
  if (status === 403) return 'You may not do this.';
  if (status === 404) return 'This no longer exists.';
  if (status === 409) return 'Someone else changed this. Reload the page.';
  if (status === 422) return 'Please check your entries.';
  return 'Something went wrong. Please try again.';
}

console.log([0, 404, 500].map(messageFor).join('\n'));
```

Output:
```text
You seem to be offline.
This no longer exists.
Something went wrong. Please try again.
```

Show the user a sentence that helps, and send the details to your log.

### Using it for changes

```typescript
async save() {
  this.saving.set(true);
  try {
    const order = await firstValueFrom(this.api.create(this.draft()));
    await this.router.navigate(['/orders', order.id]);
  } catch (err) {
    this.message.set('The order was not saved.');
  } finally {
    this.saving.set(false);
  }
}
```

For a single write, `firstValueFrom` with `async` is easy to read. While `saving()` is true, disable the button. For reading data to show it, the next lesson has a better tool.

### Exercise

Write an interceptor `traceInterceptor` that adds the header `X-Trace` with a new id to each request, and logs method, address and duration in milliseconds when the request ends, with or without an error.

### Solution

```typescript
export const traceInterceptor: HttpInterceptorFn = (req, next) => {
  const start = performance.now();
  const trace = crypto.randomUUID();
  return next(req.clone({ setHeaders: { 'X-Trace': trace } })).pipe(
    finalize(() => {
      const ms = Math.round(performance.now() - start);
      console.log(req.method, req.url, `${ms} ms`, trace);
    }),
  );
};
```

`finalize` runs after success, after an error and after a cancelled request, so no case is missed.

### Key points

- `HttpClient` methods return cold Observables, so a request is sent only at `subscribe`.
- The type in `get<T>` is not checked at run time.
- Interceptors add behavior to all requests, and requests are changed with `clone`.
- Send tokens only to your own server.
- Status 0 means that no answer arrived.

### Questions

Question: You call `api.delete(id)` in a click handler and nothing appears in the network tab. Why?
Answer: The method returns a cold Observable, and nobody subscribed. Subscribe to it, or await firstValueFrom. The request is sent at that moment.

Question: What is an interceptor good for?
Answer: For work that all requests or answers share, such as adding a token, logging, measuring time or reacting to status 401. It is one function in one place, so single services do not repeat it.

Question: What does status 0 in an HttpErrorResponse mean?
Answer: The browser got no usable answer. Typical causes are no connection, a blocked cross-origin call or an aborted request. It is not a status that the server sent.

Question: Does `http.get<User>` guarantee that you get a User?
Answer: No. The type is removed at compile time and only tells TypeScript what you expect. If the data may differ, check it at run time with a schema or a function, close to the request.

## Loading data with resources
Reading data for a screen has the same parts every time: send the request when an id is known, send it again when the id changes, cancel the old one, show a loading sign, show an error, offer "Try again". Written by hand, this is thirty lines and two or three bugs. A **resource** does all of it and gives the result as signals. The resource functions have been stable since version 22.

### httpResource

```typescript
@Component({
  selector: 'app-order-page',
  template: `
    @if (order.isLoading()) {
      <p>Loading...</p>
    } @else if (order.error()) {
      <p role="alert">Could not load the order.</p>
      <button (click)="order.reload()">Try again</button>
    } @else if (order.hasValue()) {
      <h2>{{ order.value().title }}</h2>
    }
  `,
})
export class OrderPage {
  readonly orderId = input.required<number>();
  readonly order = httpResource<Order>(() => `/api/orders/${this.orderId()}`);
}
```

The function returns the address. It is reactive like a `computed`: it reads `orderId()`, so a new id leads to a new request. A request that is still running is cancelled, so an old answer cannot replace a new one. This is the behavior of `switchMap`, without RxJS.

Unlike `http.get`, a resource is **not lazy**. It starts by itself. If the function returns `undefined`, no request is sent, and the status is `idle`. Use this when a value is still missing: `() => (this.userId() ? '/api/users/' + this.userId() : undefined)`.

| Member | Meaning |
|---|---|
| `value()` | the data, or the default value |
| `hasValue()` | true if there is a value |
| `isLoading()` | true during the first load and a reload |
| `error()` | the error, or `undefined` |
| `status()` | `idle`, `loading`, `reloading`, `resolved`, `error` or `local` |
| `reload()` | loads again with the same parameters |
| `set`, `update` | change the value locally |

> Reading `value()` while the resource is in the error state throws that error. Check `hasValue()` first, as the template above does.

### Requests with more details

```typescript
readonly text = signal('');
readonly page = signal(1);

readonly products = httpResource<Product[]>(
  () => ({ url: '/api/products', params: { q: this.text(), page: this.page() } }),
  { defaultValue: [] },
);
```

With `defaultValue`, the value is an empty list and never `undefined`. When the parameters change, the old value is dropped while the new one loads. During `reload()`, it stays visible.

The option `parse` runs a function over the answer. It is the right place for a schema check, and its result decides the type.

`httpResource` uses `HttpClient` inside, so interceptors work. It is meant for **reading**. Do not use it for `POST` or `DELETE`: a cancelled or repeated write is dangerous, as with `switchMap`.

### resource for everything else

When the data does not come from `HttpClient`, use `resource` with an async loader.

```typescript
readonly report = resource({
  params: () => ({ year: this.year() }),
  loader: async ({ params, abortSignal }) => {
    const res = await fetch(`/files/${params.year}.json`, {
      signal: abortSignal,
    });
    if (!res.ok) throw new Error(`Status ${res.status}`);
    return (await res.json()) as Report;
  },
});
```

`params` is the reactive part. Signals read in the **loader** are not tracked. This is a common mistake: a filter that is read only in the loader does not cause a reload. `abortSignal` cancels the old `fetch`. `rxResource` is the same with a `stream` function that returns an Observable.

### After a change

After saving, the list on the screen is old. There are three ways to repair that.

- `this.orders.reload()` asks the server again. It is simple and always right.
- `this.orders.update((all) => [...all, created])` puts the server's answer into the list. It is faster, and the status becomes `local`.
- **Optimistic update:** change the list first, send the request, and put the old value back if it fails. Use it only where success is nearly certain, such as a "like" button.

### Waiting for the user to stop typing

A resource sends a request for each new value of `text`. For a search you want a pause first. One way is to set the signal only after a pause, with a timer or RxJS `debounceTime` between the field and the signal. Version 22 also has an experimental function `debounced(signal, ms)`.

### Where resources should live

A resource in a component is loaded each time the component is created. In a root service, it is loaded once and shared. For apps with much server data, where many screens need caching, background updates and common keys, teams often add a query library for Angular. The ideas stay the same: a key, a loader, a state and a way to mark data as old.

### Exercise

A page shows the weather for a city from `/api/weather?city=...`. It has a signal `city` that starts empty. While it is empty, no request may go out. Write the resource and the template parts for idle, loading, error and result. The result has a number `degrees`.

### Solution

```typescript
@Component({
  selector: 'app-weather',
  template: `
    @if (weather.status() === 'idle') {
      <p>Choose a city.</p>
    } @else if (weather.isLoading()) {
      <p>Loading...</p>
    } @else if (weather.hasValue()) {
      <p>{{ weather.value().degrees }} degrees</p>
    } @else {
      <button (click)="weather.reload()">Failed. Try again</button>
    }
  `,
})
export class WeatherBox {
  readonly city = signal('');
  readonly weather = httpResource<{ degrees: number }>(() =>
    this.city()
      ? { url: '/api/weather', params: { city: this.city() } }
      : undefined,
  );
}
```

Each state has its own branch, so the user always sees what is going on. Passing `city` in `params` encodes names with spaces correctly.

### Key points

- A resource loads data again when a signal in its request function changes.
- It cancels old requests and gives value, error and loading state as signals.
- Return `undefined` to send no request.
- Check `hasValue()` before `value()`.
- Resources are for reading. Send changes with `HttpClient`, then reload or update.

### Questions

Question: What does httpResource do that http.get does not?
Answer: It starts by itself, repeats the request when its signals change, cancels the outdated one, and offers value, error and loading state as signals. http.get returns a cold Observable, and you must handle all this yourself.

Question: A filter signal is read inside the loader of a resource, but changing it does not load new data. Why?
Answer: Only the params function is tracked. The loader runs outside the reactive part. Read the filter in params and use the value that is passed to the loader.

Question: Why should you not send a POST with a resource?
Answer: Resources cancel a running request when the parameters change and may run again at a reload. For writes, this can lose or repeat a change. Use HttpClient in an event handler, where one action sends one request.

Question: How do you keep a list correct after you added an item on the server?
Answer: Reload the resource, or put the object that the server returned into the local value with update. Reloading is simpler and also brings changes of other users. An optimistic update needs a way back when the request fails.

## Routes, links and parameters
In a single-page app, the browser loads one HTML page, and JavaScript changes the content. But users expect addresses: they save a link, press "Back" and open a second tab. The **router** connects the address with the component that should be shown.

### A list of routes

```typescript
export const routes: Routes = [
  { path: '', component: Home, title: 'Shop' },
  { path: 'orders', component: OrderList, title: 'Orders' },
  { path: 'orders/:orderId', component: OrderPage },
  { path: 'start', redirectTo: '', pathMatch: 'full' },
  { path: '**', component: NotFound },
];
```

The app configuration contains `provideRouter(routes)`. The router reads the list from top to bottom, and the **first match wins**. So `**`, which matches everything, must be last. A path has no slash at the start. `:orderId` is a parameter: it matches any text in this place.

`pathMatch: 'full'` means that the whole rest of the address must match. The default is `prefix`. An empty path is a prefix of every address, so a redirect from `''` needs `full`.

### Outlet and links

```typescript
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <nav>
      <a routerLink="/" routerLinkActive="active"
         [routerLinkActiveOptions]="{ exact: true }">Home</a>
      <a routerLink="/orders" routerLinkActive="active">Orders</a>
    </nav>
    <main><router-outlet /></main>
  `,
})
export class App {}
```

`<router-outlet />` marks the place where the matching component appears. The navigation around it stays.

`routerLink` changes the address without loading the page anew. A plain `href="/orders"` would restart the whole app and lose its state. For parameters use a list: `[routerLink]="['/orders', order.id]"`. A link that starts with a slash counts from the root, and one without counts from the present route.

`routerLinkActive` sets a class when the link fits the address. Without `exact`, the link to `/` would always be active.

### Reading parameters

With `provideRouter(routes, withComponentInputBinding())`, the router sets inputs with matching names.

```typescript
export class OrderPage {
  readonly orderId = input.required<string>();
  readonly tab = input<string>();
  readonly order = httpResource<Order>(() => `/api/orders/${this.orderId()}`);
}
```

For the address `/orders/7?tab=items`, `orderId` is `'7'` and `tab` is `'items'`. Values from the address are always text. Use `transform: numberAttribute` if you need a number.

The other way is `inject(ActivatedRoute)`. It has Observables such as `paramMap` and `queryParamMap`, and a `snapshot` with the values of the moment.

Here is a famous trap. If the user goes from `/orders/7` to `/orders/8`, the route is the same, so Angular **keeps the component** and only changes the parameter. The constructor and `ngOnInit` do not run again. Code that reads `snapshot` once keeps showing order 7. An input signal or the Observable follows the change.

### Moving by code

```typescript
private readonly router = inject(Router);

async done(id: number) {
  await this.router.navigate(['/orders', id], {
    queryParams: { tab: 'items' },
  });
}
```

`navigate` takes a list of parts, and `navigateByUrl('/orders/7')` takes a full address. Both return a promise with `true` when it worked. With `replaceUrl: true`, "Back" does not return to the page before. `queryParamsHandling: 'merge'` keeps the other query parameters.

### Nested routes

Some pages share a frame, for example an account area with tabs.

```typescript
{
  path: 'account',
  component: AccountFrame,
  children: [
    { path: '', redirectTo: 'profile', pathMatch: 'full' },
    { path: 'profile', component: Profile },
    { path: 'invoices', component: Invoices },
  ],
}
```

`AccountFrame` has its own `<router-outlet />`, where the child appears. When the user changes the tab, the frame stays as it is.

### What belongs in the address

Everything that a user would expect in a shared link: which record, which tab, search text, filter, page number. Then "Back", reload and sharing work without more code. Things such as an open menu stay in a signal. Never put secrets into an address, because it is stored in the history and in logs.

### The server's part

A user can open `/orders/7` directly. The web server has no such file and would answer 404. It must send `index.html` for unknown paths, so that the router can do its work. This setting is often forgotten at the first release. If you cannot change the server, `withHashLocation()` uses addresses such as `/#/orders/7`.

### Exercise

A help area has the addresses `/help`, which shows a list, `/help/payment` for an article with the name in the address, and anything else shows the "not found" page. Both help pages share a component `HelpFrame`. Write the routes.

### Solution

```typescript
export const routes: Routes = [
  {
    path: 'help',
    component: HelpFrame,
    children: [
      { path: '', component: HelpList, title: 'Help' },
      { path: ':article', component: HelpArticle },
    ],
  },
  { path: '**', component: NotFound },
];
```

`HelpArticle` gets an input `article`. If no such article exists, the component itself must say so, because the router matches any text.

### Key points

- The first matching route wins, so `**` stands last.
- `routerLink` changes the screen without a page load, and `<router-outlet />` shows the match.
- The component is kept when only a parameter changes, so react to the parameter.
- Values from the address are text.
- The web server must send `index.html` for unknown paths.

### Questions

Question: The user clicks from order 7 to order 8, the address changes, but the page still shows order 7. Why?
Answer: The route is the same, so Angular keeps the component and does not run the constructor or ngOnInit again. The code read the parameter once, from the snapshot. Use an input signal with component input binding, or the paramMap Observable.

Question: The app works with links, but reloading `/orders` gives a 404 from the server. What is missing?
Answer: The server looks for a file with this name. It must be set up to return index.html for paths that are not files, so that the Angular router can handle them.

Question: What is the difference between a route parameter and a query parameter?
Answer: A route parameter is part of the path and usually names the thing that is shown, such as `/orders/7`. A query parameter stands after the question mark and is optional, for filters, tabs or page numbers. Route parameters are part of matching, and query parameters are not.

Question: When do you need `pathMatch: 'full'`?
Answer: For a redirect from an empty path. By default the router compares only the beginning, and an empty path is the beginning of every address, so the redirect would match everything.

## Guards, resolvers and lazy loading
Two questions come up when the app grows. Who may open a page? And why must a visitor download the admin area to see the start page? Both are answered in the route list.

### Lazy loading

```typescript
export const routes: Routes = [
  { path: '', component: Home },
  {
    path: 'reports',
    loadComponent: () => import('./reports').then((m) => m.Reports),
  },
  {
    path: 'admin',
    loadChildren: () => import('./admin/routes').then((m) => m.adminRoutes),
  },
];
```

`import()` with brackets loads a file when it is called. The build puts `Reports`, and everything that only it uses, into its own file, a **chunk**. The browser downloads it at the first visit. `loadComponent` is for one screen, and `loadChildren` for a whole area with its own list of routes.

It works only if no other file imports `Reports` in the normal way. One forgotten `import { Reports }` for a constant puts the component back into the first download. Also, a component used by the start page should not be lazy, because then the user waits for one more request.

With `provideRouter(routes, withPreloading(PreloadAllModules))`, the router loads the lazy parts in the background after the first screen. You can write your own strategy, for example to load only routes with a mark in their `data`.

### Guards

A guard is a function that the router calls before it changes the page.

```typescript
export const signedInGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  if (auth.user()) return true;
  return inject(Router).createUrlTree(['/login'], {
    queryParams: { from: state.url },
  });
};
```

```typescript
{ path: 'account', component: Account, canActivate: [signedInGuard] }
```

A guard returns `true` to go on, `false` to stay, or an address to go somewhere else. It can also return a promise or an Observable of these. Returning the address is better than calling `navigate` and returning `false`, because there is then only one navigation. The parameter `from` lets the login page send the user back.

| Guard | Question |
|---|---|
| `canMatch` | May this route be considered at all? |
| `canActivate` | May the user open it? |
| `canActivateChild` | The same for all child routes |
| `canDeactivate` | May the user leave it? |

If `canMatch` says no, the router goes on searching the list. So one path can show different components for different roles, and the code of a lazy area is not even downloaded. With `canActivate`, a match is final.

`canDeactivate` receives the component, so it can ask about unsaved changes:

```typescript
export const unsavedGuard: CanDeactivateFn<{ hasChanges(): boolean }> = (
  page,
) => !page.hasChanges() || confirm('Leave without saving?');
```

It covers only moves inside the app. Closing the tab needs the browser event `beforeunload`.

> A guard is not security. The code runs in the browser, and the user can change it or call the API directly. The server must check the rights for every request. A guard only spares honest users a useless page.

### Resolvers

A resolver loads data **before** the page is shown.

```typescript
export const orderResolver: ResolveFn<Order> = (route) =>
  inject(OrderApi).get(Number(route.paramMap.get('orderId')));
```

With `resolve: { order: orderResolver }` in the route, the component gets an input `order`. The page never appears half empty. But the user clicks and sees nothing happen until the data is there, and an error stops the navigation. For most pages, a resource in the component is better, because the frame shows at once. Use a resolver for small, fast data without which the page makes no sense.

Resolvers of one route run in parallel. An Observable that never sends a value blocks the navigation forever.

### The order of events

1. The router matches the address, running `canMatch` and loading lazy route lists.
2. `canDeactivate` of the pages that will be left.
3. `canActivateChild` and `canActivate` of the new pages.
4. Resolvers run.
5. Lazy components are loaded, the old page is destroyed and the new one created.

`router.events` is an Observable of all steps. `NavigationEnd` is used for page statistics, and `NavigationStart` for a loading bar. In an app that also moves the focus, `NavigationEnd` is the moment to do it.

### Settings worth knowing

| Feature function | Effect |
|---|---|
| `withComponentInputBinding()` | parameters become inputs |
| `withPreloading(...)` | loads lazy parts early |
| `withInMemoryScrolling(...)` | scrolls to the top or restores the position |
| `withViewTransitions()` | animates the change with a browser feature |
| `withDebugTracing()` | logs every step to the console |

### Exercise

Signed-in admins should see `AdminHome` at `/dashboard`, everybody else `UserHome` at the same address. The admin code should not be downloaded by others. Write the routes and the guard.

### Solution

```typescript
export const adminOnly: CanMatchFn = () => inject(AuthService).isAdmin();

export const routes: Routes = [
  {
    path: 'dashboard',
    canMatch: [adminOnly],
    loadComponent: () => import('./admin-home').then((m) => m.AdminHome),
  },
  { path: 'dashboard', component: UserHome },
];
```

If the guard returns `false`, the router tries the next entry, which has the same path. `canActivate` could not do this, because it would only block the page.

### Key points

- `loadComponent` and `loadChildren` split the code, so users download only what they open.
- A guard returns true, false or another address.
- `canMatch` lets the router try other routes and prevents the download.
- Guards improve the experience. The server must protect the data.
- Resolvers delay the page. Prefer loading in the component with a visible state.

### Questions

Question: What is the difference between canActivate and canMatch?
Answer: canActivate runs after a route was chosen and can only allow, block or redirect. canMatch runs during matching. If it returns false, the router ignores the route and tries the next one, and lazy code of that route is not loaded.

Question: You made a route lazy, but the first download did not get smaller. What would you check?
Answer: Whether another file imports the component or something from its file in the normal way. Then the build puts it into the main bundle. A look at the bundle with an analyzer shows which file holds it.

Question: Is an admin page safe if a guard protects it?
Answer: No. The guard is JavaScript in the user's browser and can be bypassed, and the API can be called without the app. The server must check who is calling and what they may do, for each request.

Question: What speaks against loading all page data with resolvers?
Answer: The user sees no reaction until the data has arrived, and an error blocks the navigation. Loading in the component shows the page frame at once and gives each part its own loading and error state.
