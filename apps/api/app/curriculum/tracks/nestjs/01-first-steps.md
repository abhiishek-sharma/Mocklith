---
title: First steps with modules, controllers and services
level: basic
---

## What NestJS is and your first project
Express gives you routes and middleware and leaves everything else open. In a small service that is pleasant. With ten developers, ten styles appear: one puts SQL into routes, another builds classes, a third passes objects through five files. **NestJS** is a framework for Node.js servers that answers these questions for everybody. It says where code goes, how parts find each other, and how input is checked, errors are handled and tests are written.

You should know TypeScript and the basics of HTTP. The examples build a service for a school that offers evening courses.

### Create a project

```bash
npm install -g @nestjs/cli
nest new school
cd school
npm run start:dev
```

The server listens on port 3000 and restarts when you save a file.

```text
school/
  src/
    main.ts               starts the server
    app.module.ts         the root module
    app.controller.ts     an example route
    app.service.ts        an example service
    app.controller.spec.ts  a unit test
  test/app.e2e-spec.ts    a test through HTTP
  nest-cli.json           settings of the CLI
  tsconfig.json
```

### The three building blocks

- A **controller** receives requests and returns answers.
- A **provider**, most often a **service**, does the work: rules, database, calls to others.
- A **module** groups the two for one topic.

```typescript
import { Controller, Get, Injectable, Module } from '@nestjs/common';

@Injectable()
export class CoursesService {
  private readonly courses = [{ id: 1, title: 'Pottery', seats: 8 }];

  findAll() {
    return this.courses;
  }
}

@Controller('courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  findAll() {
    return this.courses.findAll();
  }
}

@Module({ controllers: [CoursesController], providers: [CoursesService] })
export class CoursesModule {}
```

`GET /courses` now returns the list as JSON.

The words with `@` are **decorators**. A decorator is a function that attaches information to a class, method or parameter. `@Controller('courses')` stores the path, and `@Get()` stores that this method answers GET. They do not run your code. Nest reads this information at the start and builds the routes from it.

Look at the constructor. The controller never writes `new CoursesService()`. It names the type, and Nest passes the object in. This is **dependency injection**. In a test you can pass another object, and if the service needs a database tomorrow, no controller changes.

`private readonly courses: CoursesService` in the parameter list is a short form of TypeScript. It declares the field and assigns the argument.

### Starting the application

```typescript
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

`NestFactory.create` begins with the **root module**, follows all `imports`, creates every provider and controller, and registers the routes. The log lists each module and each route. If your address is missing there, the module was not imported.

So connect the new module to the root:

```typescript
@Module({ imports: [CoursesModule] })
export class AppModule {}
```

### Express or Fastify underneath

Nest does not contain an HTTP server of its own. It uses an **adapter**. The default is Express, and Fastify is the other choice, which handles more requests per second in simple cases. As long as you use the decorators of Nest and not the raw request object, your code does not depend on this choice.

### Generating files

```bash
nest generate resource courses
nest g module payments
nest g service payments
```

`resource` creates module, controller, service, data classes and tests for one topic, and adds the module to its parent. Use it at the beginning, and delete what you do not need.

### When Nest is a good choice

| Situation | Better choice |
|---|---|
| Large API, several developers, long life | Nest |
| Three routes for a webhook | Express, Fastify or Hono |
| Function that must start in milliseconds | something smaller |
| Team comes from Angular, Spring or .NET | Nest, since the ideas are familiar |

The price is more files and more concepts. You pay it at the start and get it back when the project grows.

### Exercise

You add a `RoomsController` with `@Controller('rooms')`, but `GET /rooms` answers 404. Name the two places to check.

### Solution

First, the controller must be listed under `controllers` in a module. Second, that module must be reachable from `AppModule` through `imports`. The start log shows it at once: without a line such as `Mapped {/rooms, GET} route`, Nest does not know the controller.

### Key points

- Controllers handle HTTP, services do the work, modules group both by topic.
- Decorators only store information, and Nest reads it at the start.
- Nest creates the objects and passes them into constructors.
- Nest runs on Express by default or on Fastify.

### Questions

Question: What does NestJS add to Express?
Answer: A fixed structure of modules, controllers and providers, dependency injection, and standard places for validation, access checks, errors and tests. HTTP itself is still handled by Express or Fastify.

Question: What does a decorator such as @Get do?
Answer: It attaches metadata to the method, here the HTTP method and the path. At the start Nest reads the metadata of all controllers and registers the routes. The decorator itself does not handle requests.

Question: A route returns 404 although the controller class exists. What is the usual reason?
Answer: The controller is not listed in a module, or its module is not imported by the root module. The start log lists all mapped routes, so a missing line shows the problem.

## Controllers: input, output and status codes
A controller is a translator. It takes values out of an HTTP request, calls a service, and says how the result goes back. It should contain almost no logic.

### Routes and parameters

```typescript
@Controller('courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  search(
    @Query('text') text?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
  ) {
    return this.courses.search(text, page);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.courses.findOne(id);
  }

  @Post()
  create(@Body() input: CreateCourseDto) {
    return this.courses.create(input);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() input: UpdateCourseDto) {
    return this.courses.update(id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.courses.remove(id);
  }
}
```

| Decorator | Gives you |
|---|---|
| `@Param('id')` | a part of the path |
| `@Query('text')` | a value after the question mark |
| `@Body()` | the parsed JSON body |
| `@Headers('x-tenant')` | a header |
| `@Ip()` | the address of the caller |
| `@Req()`, `@Res()` | the raw request and response objects |

Parts of the path and query values are always text. TypeScript does not change that: with `@Param('id') id: number`, the variable still holds `"7"` while the program runs. `ParseIntPipe` converts it, and answers 400 if it is not a whole number. A **pipe** is a function that a value passes before it reaches the method. There are also `ParseUUIDPipe`, `ParseBoolPipe`, `ParseEnumPipe` and others.

### The order of routes

Routes are compared in the order in which they are written. With `@Get(':id')` above `@Get('popular')`, a call to `/courses/popular` reaches the first one, and `ParseIntPipe` answers 400. So write fixed paths before those with parameters.

### Status codes and headers

The default is 200, and 201 for POST. Change it with `@HttpCode(204)`. Set a fixed header with `@Header('Cache-Control', 'no-store')`, and a redirect with `@Redirect('/new', 301)`.

Errors are exceptions. A service or controller throws, and Nest turns it into an answer:

```typescript
findOne(id: number): Course {
  const course = this.courses.find((c) => c.id === id);
  if (!course) {
    throw new NotFoundException(`Course ${id} does not exist`);
  }
  return course;
}
```

```text
HTTP/1.1 404 Not Found

{"message":"Course 9 does not exist","error":"Not Found","statusCode":404}
```

There is a class for each common code: `BadRequestException`, `UnauthorizedException`, `ForbiddenException`, `ConflictException` and more. An ordinary `Error` becomes 500 with a neutral text, and its details go only to the log.

### What you may return

Return an object, a list or a text, or a promise of one. Nest waits for it and writes JSON. If you return nothing, the body is empty. Many beginners forget this case: `return undefined` for an unknown id gives status 200 with an empty body. Throw instead.

### Taking over the response

If you inject `@Res()`, Nest steps back and expects you to send the answer. If your method then only returns a value, the request hangs until it times out. This is a common trap:

```typescript
@Get('export')
export(@Res({ passthrough: true }) res: Response): StreamableFile {
  res.set({ 'Content-Type': 'text/csv' });
  return new StreamableFile(this.courses.csvStream());
}
```

With `passthrough: true`, you can set headers or cookies, and Nest still sends the returned value. `StreamableFile` sends a stream or a buffer without turning it into JSON.

### Keep controllers thin

A controller that calculates prices cannot be used by a scheduled job or by a GraphQL API. Move everything that is not about HTTP into the service. The service on the other side should not know `Request` or `Response`. Throwing `NotFoundException` from a service is a common compromise in Nest. If the service is also used without HTTP, throw your own error class and translate it at the border.

### Exercise

Write a handler for `GET /courses/:id/students?limit=20`. The limit is optional with the default 50, and both must be numbers.

### Solution

```typescript
@Get(':id/students')
students(
  @Param('id', ParseIntPipe) id: number,
  @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
) {
  return this.courses.students(id, Math.min(limit, 100));
}
```

Pipes run from left to right. The default comes first, because `ParseIntPipe` would refuse the missing value. `Math.min` keeps a client from asking for a million rows.

### Key points

- Decorators on parameters say where each value comes from.
- Path and query values are text until a pipe converts them.
- Fixed routes stand above routes with parameters.
- Throw exceptions for errors, and use `@Res()` only with `passthrough: true`.

### Questions

Question: You declare @Param('id') id: number, and id === 7 is false for /courses/7. Why?
Answer: Types are gone at run time, so id is the text "7". Add ParseIntPipe or a global ValidationPipe with transform, which convert the value and refuse wrong ones.

Question: A request never gets an answer after you added @Res() to the method. Why?
Answer: With the raw response injected, Nest leaves the sending to you and ignores the return value. Call res.json yourself, or use passthrough: true so that Nest sends the returned value.

Question: What does Nest answer when a method returns undefined?
Answer: Status 200, or 201 for POST, with an empty body. For something that does not exist you must throw NotFoundException yourself.

Question: /courses/popular gives 400 with "numeric string is expected". What happened?
Answer: The route :id stands above popular, so it matched first and its ParseIntPipe refused the word. Put the fixed route first.

## Providers and modules
Your service works. Now a second topic needs it: enrollments must ask whether a course has free seats. How does one part of the application get at another, without everything depending on everything?

### Providers

A **provider** is anything that Nest can create and inject. A class becomes one in two steps: the decorator `@Injectable()`, and an entry under `providers` in a module.

```typescript
@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly courses: CoursesService,
    private readonly mail: MailService,
  ) {}

  async enroll(courseId: number, studentId: number) {
    const course = this.courses.findOne(courseId);
    if (this.countFor(courseId) >= course.seats) {
      throw new ConflictException('The course is full');
    }
    const enrollment = this.save(courseId, studentId);
    await this.mail.confirm(enrollment);
    return enrollment;
  }
}
```

By default there is one object of each provider in the whole application, a **singleton**. All requests share it. So never keep data of one user in a field. The next request, which may run at the same time, would see it.

### Modules are borders

A provider is **private** to its module. `EnrollmentsModule` cannot use `CoursesService` just because it exists. Two steps open the way:

```typescript
@Module({
  controllers: [CoursesController],
  providers: [CoursesService, SeatPlanner],
  exports: [CoursesService],
})
export class CoursesModule {}

@Module({
  imports: [CoursesModule, MailModule],
  controllers: [EnrollmentsController],
  providers: [EnrollmentsService],
})
export class EnrollmentsModule {}
```

`exports` is the public face of a module. `SeatPlanner` is not in it, so nobody outside can use it, and you may change it freely. The other side needs `imports`.

| Field | Contains |
|---|---|
| `controllers` | controllers that this module creates |
| `providers` | services and other providers of this module |
| `imports` | modules whose exports this module needs |
| `exports` | providers, or imported modules, that others may use |

### The most frequent error message

```text
Nest can't resolve dependencies of the EnrollmentsService (?, MailService).
Please make sure that the argument CoursesService at index [0] is available
in the EnrollmentsModule context.
```

The question mark shows which argument is missing. Check in this order:

1. Is the provider listed in its own module?
2. Is it exported there?
3. Does the present module import that module?
4. If the message says `Object` or `dependency` instead of a class name, the type was an interface, or two files import each other in a circle.

A tempting wrong repair is to add `CoursesService` to the `providers` of `EnrollmentsModule`. The message goes away, but now there are **two** objects. If the service holds a cache or a connection, each module has its own, and they disagree.

### Global and dynamic modules

`@Global()` on a module makes its exports available everywhere without an import. This suits a few technical things, such as configuration, a logger or the database connection. If every module is global, nobody can see any more who uses what.

Some modules take options:

```typescript
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forFeature([Course]),
  ],
})
export class CoursesModule {}
```

Such a method returns a module description that is built with the options, a **dynamic module**. By custom, `forRoot` configures something once for the whole application in the root module, and `forFeature` adds the part that one module needs.

### How to cut an application

Cut by topic and not by kind of file. `courses/`, `enrollments/` and `payments/` each hold their controller, services, data classes and tests. A folder `controllers/` with thirty files from thirty topics helps nobody.

Good modules have few exports and import few others. If two modules import each other, something is in the wrong place. A later lesson shows how to resolve such a circle.

### Exercise

`ReportsModule` needs `MailService`. `MailModule` lists it in `providers` and `exports`. `ReportsModule` has `providers: [ReportsService, MailService]` and imports nothing. The app starts. What is wrong?

### Solution

`ReportsModule` creates its own `MailService`. It works as long as the service has no state and all its own dependencies happen to be available there. But there are now two objects, for example two connection pools or two rate limits. Remove `MailService` from the providers and add `imports: [MailModule]`.

### Key points

- A provider is one shared object by default, so it must not hold data of a request.
- Providers are private to their module. `exports` and `imports` open them.
- Listing a foreign service under your own providers creates a second object.
- Cut modules by topic, with few exports.

### Questions

Question: Nest says it cannot resolve CoursesService in EnrollmentsModule. What do you do?
Answer: Export CoursesService from CoursesModule and import CoursesModule in EnrollmentsModule. Adding the service to the providers of the second module would only create a second instance.

Question: Why must a service not store the current user in a field?
Answer: Providers are singletons, so all requests share the object. While one request waits for the database, another one overwrites the field, and the first continues with the wrong user.

Question: What is the difference between forRoot and forFeature?
Answer: It is a convention for dynamic modules. forRoot sets up something once for the whole app, such as the connection. forFeature registers the part that a single module needs, such as its tables.

Question: When is @Global() acceptable?
Answer: For technical basics that nearly every module needs, such as configuration or logging. For business modules it hides dependencies and makes later splitting hard.

## DTOs and the ValidationPipe
`@Body() input: CreateCourseDto` looks safe, but it is only a promise to the compiler. At run time, `input` is whatever the client has sent: a text instead of a number, a missing title, an extra field `isAdmin`. **Validation** turns the promise into a fact.

### A class with rules

A **DTO**, data transfer object, describes the shape of the data that comes in. Install the two libraries first: `npm install class-validator class-transformer`.

```typescript
import { Type } from 'class-transformer';
import {
  IsDate, IsEmail, IsInt, IsOptional, IsString, Length, Max, Min,
} from 'class-validator';

export class CreateCourseDto {
  @IsString()
  @Length(3, 80)
  title: string;

  @IsInt()
  @Min(1)
  @Max(40)
  seats: number;

  @Type(() => Date)
  @IsDate()
  startsAt: Date;

  @IsOptional()
  @IsEmail()
  contact?: string;
}
```

With the option `strict` in `tsconfig.json`, write `title!: string`, because TypeScript cannot see who fills the field.

Switch the check on for the whole application in `main.ts`:

```typescript
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
);
```

A wrong body now never reaches the controller:

```text
HTTP/1.1 400 Bad Request

{"message":["title must be longer than or equal to 3 characters",
 "seats must not be greater than 40"],
 "error":"Bad Request","statusCode":400}
```

### The three options

- `whitelist` removes fields without a decorator. Without it, `isAdmin: true` travels on into your service and perhaps into the database. This attack is called **mass assignment**.
- `forbidNonWhitelisted` answers 400 for such fields. Clients then notice typing mistakes.
- `transform` turns the plain object into an instance of the class. It also converts simple parameters by their type, so `@Param('id') id: number` really becomes a number.

A field without any decorator is removed by `whitelist`. If a value vanishes mysteriously, you have forgotten a decorator.

### Why a class and not an interface

Interfaces exist only for the compiler and vanish when TypeScript is translated. The pipe needs something that exists while the program runs. A class does, and it carries the rules. For the same reason, do not import a DTO with `import type`. Then nothing is left at run time, and the validation silently does nothing.

### Useful decorators

| Decorator | Checks |
|---|---|
| `@IsString()`, `@IsInt()`, `@IsBoolean()` | the type |
| `@IsIn(['a', 'b'])`, `@IsEnum(Level)` | one of several values |
| `@IsUUID()`, `@IsUrl()`, `@IsISO8601()` | the format |
| `@Matches(/^[A-Z]{3}$/)` | a pattern |
| `@IsArray()`, `@ArrayMaxSize(20)` | lists |
| `@ValidateNested({ each: true })` | objects inside |
| `@IsOptional()` | skips all checks for `null` and `undefined` |

Nested objects need two decorators, or they are not checked:

```typescript
export class CreateOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  lines: OrderLineDto[];
}
```

`@Type` says which class to build from each plain object. TypeScript keeps only "Array" at run time, not what is in it.

### Variants of a DTO

An update accepts the same fields, all optional. Do not copy the class:

```typescript
import { OmitType, PartialType } from '@nestjs/mapped-types';

export class UpdateCourseDto extends PartialType(
  OmitType(CreateCourseDto, ['startsAt'] as const),
) {}
```

`PartialType`, `PickType`, `OmitType` and `IntersectionType` build a new class and take the validation rules along. If you use the Swagger package, import them from there, so that the API description knows them too.

### Checks that need the database

"This title is not used yet" does not belong into a DTO. It needs a query and may be out of date a moment later. Check it in the service, and let a unique index in the database decide.

Other libraries work too. A pipe is a small class with a method `transform(value)`, so a schema of Zod can be used in ten lines. Choose one library per project.

### Exercise

Queries such as `?from=2026-03-01&levels=a,b` should become a DTO with a `Date` and a list of texts. Write it.

### Solution

```typescript
export class CourseQueryDto {
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsIn(['a', 'b', 'c'], { each: true })
  levels?: string[];
}
```

`@Transform` runs before the checks. It splits only text, because a client can also send `levels=a&levels=b`, which arrives as a list. `each: true` applies the rule to every element.

### Key points

- Types vanish at run time, so input must be checked while the program runs.
- `whitelist` drops unknown fields and prevents mass assignment.
- A DTO is a class, imported as a value and not as a type.
- Nested objects need `@ValidateNested` and `@Type`.

### Questions

Question: Why must a DTO be a class?
Answer: The ValidationPipe needs a value that exists at run time and carries the rules in its metadata. Interfaces and types are removed by the compiler.

Question: What does whitelist: true protect against?
Answer: Extra fields in the body, for example role or isAdmin, that would otherwise be passed on to the database. Only fields with a decorator stay.

Question: The rules of an object inside a list are ignored. What is missing?
Answer: ValidateNested with each: true, and Type with the class of the elements. Without Type, the elements stay plain objects without rules.

Question: Where do you check that an email address is still free?
Answer: In the service, with a unique index in the database as the final judge. A DTO checks only the shape of the data, and another request could take the address right after the check.
