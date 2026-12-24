---
title: The basics
level: basic
---

## Modules, controllers and providers
NestJS gives a Node.js server a fixed structure in TypeScript. A controller receives requests and returns answers. A provider, usually a service, holds the business logic. A module groups the two for one topic and says what it shares. Nest creates the objects and passes them into constructors, so a controller never writes `new TasksService()`. This makes parts easy to replace in tests. A provider is private to its module by default. To use it elsewhere, list it in `exports` and import the module there. Under the surface, Nest runs on Express by default, or on Fastify.

```typescript
@Injectable()
export class TasksService {
  private tasks = [{ id: 1, title: 'Plan the week' }];
  findOne(id: number) {
    return this.tasks.find((t) => t.id === id);
  }
}

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    const task = this.tasks.findOne(id);
    if (!task) throw new NotFoundException();
    return task;
  }
}

@Module({
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}
```

### Key points

- Export the service from its own module and import that module in the other one.

### Questions

Question: Another module wants to use TasksService and Nest says it cannot resolve the dependency. What should you do?
Answer: Export the service from its own module and import that module in the other one. Providers are private to their module unless they are exported.

## Pipes validate the input
A pipe works on a value before it reaches your method. It can convert it, such as text to a number, or reject it. For JSON bodies, write a DTO class with validation decorators and turn on the `ValidationPipe`. It must be a class, not an interface, because interfaces are gone after TypeScript is compiled and Nest needs something to read at runtime. A bad body then gets status 400 before your code runs.

Turn on `whitelist`, so that unknown fields are removed. Without it, a client could send `isAdmin` along with the normal fields and your code may pass it on to the database.

```typescript
export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  name: string;
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }
}

// main.ts
app.useGlobalPipes(
  new ValidationPipe({ whitelist: true, transform: true }),
);
```

### Key points

- Interfaces exist only for the TypeScript compiler and disappear at runtime.

### Questions

Question: Why must a DTO be a class and not an interface?
Answer: Interfaces exist only for the TypeScript compiler and disappear at runtime. The validation pipe needs a real class with its decorators to know the rules.
