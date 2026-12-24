---
title: First steps
level: basic
---

## Create an application and follow a request
A web application has to receive a request, find the right code, read a database, build a page and send it back. In most languages you choose and connect a library for each step. **Ruby on Rails** has made these choices for you. If you follow its naming rules, the parts find each other without configuration. This idea is called **convention over configuration**, and it is the reason why small teams build a lot with Rails. You need basic Ruby first: classes, blocks, hashes and symbols.

### Create and run

```bash
gem install rails
rails new library
cd library
bin/rails generate scaffold Book title:string pages:integer
bin/rails db:migrate
bin/dev
```

`rails new` creates the project and installs the gems. By default the database is an SQLite file, so nothing else must run. Add `--database=postgresql` if you want PostgreSQL. `generate scaffold` writes a table, a model, a controller, pages and tests for books. `db:migrate` creates the table. Then open `http://localhost:3000/books`, and you can add, edit and delete books. (`bin/dev` starts the server together with other processes that your project may need, and `bin/rails server` starts only the server.)

A scaffold is good for learning and for trying an idea. Read every file that it made. In real work you will write most of them by hand, because real pages rarely look like a scaffold.

### Model, view, controller

| Part | Task | Place |
|---|---|---|
| Model | data and its rules, one class per table | `app/models/book.rb` |
| View | the HTML | `app/views/books/show.html.erb` |
| Controller | takes the request, asks the model, chooses the answer | `app/controllers/books_controller.rb` |

Follow a request for `/books/5`:

1. The web server Puma receives it and passes it through a chain of middleware.
2. The **router** reads `config/routes.rb`. The line `resources :books` connects `GET /books/5` with the method `show` of `BooksController`.
3. Rails creates a new controller object and calls `show`.
4. The method loads the book and stores it in `@book`.
5. If the method does not say otherwise, Rails renders `app/views/books/show.html.erb`. The instance variables of the controller are available there.
6. The page is put into the layout `app/views/layouts/application.html.erb` and sent back.

```ruby
class BooksController < ApplicationController
  def show
    @book = Book.find(params[:id])
  end
end
```

Look at the names: the table is `books`, the model `Book`, the controller `BooksController`, its file `books_controller.rb` and its folder of views `books`. If you break a name, Rails does not find the part. When you see an error such as `uninitialized constant` or `Missing template`, check singular, plural and spelling first.

### Other places to know

- `config/routes.rb` holds the addresses, and `config/database.yml` the databases.
- `db/migrate` holds the changes to the tables, and `db/schema.rb` their present state.
- `app/jobs`, `app/mailers` and `app/helpers` hold background work, mail and small functions for views.
- `test/` holds the tests, and `log/development.log` shows each request with its queries.
- `Gemfile` lists the gems.

### Three environments

Rails runs in `development`, `test` or `production`. Each has a file in `config/environments` and its own database. In development, code is loaded again after each change, and errors are shown in the browser. In production, code is loaded once, and visitors see a plain error page. `RAILS_ENV` chooses the environment.

### Commands for every day

| Command | Does |
|---|---|
| `bin/rails console` | a Ruby prompt with your application loaded |
| `bin/rails routes -c books` | the routes of one controller |
| `bin/rails db:migrate` | run new migrations |
| `bin/rails generate model Author name` | model, migration and test |
| `bin/rails destroy model Author` | take a generator back |
| `bin/rails test` | run the tests |
| `bin/rails console --sandbox` | a console that undoes all changes at the end |

### Exercise

Generate a scaffold for notes with a title and a text. Which address shows the form for a new note, which file holds that page, and which method handles the button?

### Solution

```bash
bin/rails generate scaffold Note title:string body:text
bin/rails db:migrate
```

The form is at `/notes/new`, in `app/views/notes/new.html.erb`, which includes the shared file `_form.html.erb`. The button sends a POST to `/notes`, and the method `create` in `NotesController` handles it. `bin/rails routes -c notes` shows this list.

### Key points

- Rails finds its parts by name, so follow the rules for singular and plural.
- The router chooses a controller method, which loads data and renders a view.
- Instance variables of the controller are available in the view.
- The log shows every request with its queries. Read it.

### Questions

Question: What does convention over configuration mean in Rails?
Answer: Rails has a default for names and places. A model Book uses the table books, and BooksController#show renders books/show. As long as you follow the names, you write no configuration, and every Rails developer finds their way in your project.

Question: What happens in Rails between a request for /books/5 and the page?
Answer: The router matches the address and calls show in BooksController with the id in params. The action loads the record into an instance variable. Rails then renders the view with the same name inside the layout and sends the HTML.

Question: What is a difference between the development and the production environment?
Answer: In development, changed code is loaded again without a restart, and errors appear with details in the browser. In production, all code is loaded once at the start, caching is on, and visitors see only a general error page.

## Routes, controllers and safe parameters
A controller is the door of your application. Everything that a visitor sends arrives there, wanted or not. This lesson shows how to describe the addresses, how to write the seven usual actions, and how to accept only the fields that you want.

### Routes

```ruby
# config/routes.rb
Rails.application.routes.draw do
  root "books#index"

  resources :books do
    resources :reviews, only: [:create, :destroy]
    member { post :archive }
    collection { get :archived }
  end

  resource :profile, only: [:show, :edit, :update]

  namespace :admin do
    resources :users
  end
end
```

`resources :books` creates these routes, and names for building links:

| Method and address | Action | Helper |
|---|---|---|
| GET `/books` | `index` | `books_path` |
| GET `/books/new` | `new` | `new_book_path` |
| POST `/books` | `create` | `books_path` |
| GET `/books/5` | `show` | `book_path(book)` |
| GET `/books/5/edit` | `edit` | `edit_book_path(book)` |
| PATCH `/books/5` | `update` | `book_path(book)` |
| DELETE `/books/5` | `destroy` | `book_path(book)` |

`member` adds an address for one book, `/books/5/archive`, and `collection` one for the list. The singular `resource` is for something that exists once per visitor, so it has no id. `namespace :admin` puts the controller into the module `Admin` and the folder `admin`.

If you add many extra actions, a resource is hiding. Instead of `post :archive`, a controller `ArchivesController` with `create` and `destroy` is often cleaner.

### The controller

```ruby
class BooksController < ApplicationController
  before_action :set_book, only: %i[show edit update destroy]

  def index
    @books = Book.order(:title)
  end

  def new
    @book = Book.new
  end

  def create
    @book = Book.new(book_params)
    if @book.save
      redirect_to @book, notice: "Book added"
    else
      render :new, status: :unprocessable_content
    end
  end

  def update
    if @book.update(book_params)
      redirect_to @book, notice: "Saved"
    else
      render :edit, status: :unprocessable_content
    end
  end

  def destroy
    @book.destroy!
    redirect_to books_path, status: :see_other
  end

  private

  def set_book
    @book = Book.find(params[:id])
  end

  def book_params
    params.expect(book: [:title, :pages, :author_id])
  end
end
```

- `before_action` runs a method before the listed actions.
- After success, **redirect**. A reload then does not send the form again.
- After a failure, **render** the form with status 422. `@book` still holds the input and the errors. Older versions call this status `:unprocessable_entity`.
- `redirect_to` and `render` do not end the method. Code after them still runs, and a second one raises `DoubleRenderError`. Write `return redirect_to(...)` if you want to leave.
- `find` raises `RecordNotFound` for an unknown id, and Rails turns that into a 404 page.
- Everything below `private` is no action, so it cannot be reached by an address.

### Strong parameters

`params` contains everything: the id from the address, the query and the form. If you wrote `Book.new(params[:book])`, a visitor could add a field such as `approved` to the form. Rails refuses this with an error. You must name the allowed fields:

```ruby
params.expect(book: [:title, :pages])                # Rails 8 and later
params.require(:book).permit(:title, :pages)         # the older form
params.expect(book: [:title, tag_ids: [], links: [[:url, :text]]])
```

`tag_ids: []` allows a list of simple values, and the double brackets allow a list of objects. `expect` also checks the structure. If somebody sends a text where an object is wanted, the answer is 400 and not a crash with 500. Fields that are not named are dropped, and the log says so. If a field is not saved, look here first.

Never permit fields that decide about rights, such as `role` or `user_id`. Set them in the code: `current_user.books.new(book_params)`.

### Other formats

```ruby
def index
  @books = Book.order(:title)
  respond_to do |format|
    format.html
    format.json { render json: @books.as_json(only: [:id, :title]) }
    format.csv { send_data to_csv(@books), filename: "books.csv" }
  end
end
```

The format comes from the end of the address, as in `/books.csv`, or from the `Accept` header.

### Exercise

Reviews belong to a book. Write `ReviewsController#create` for `POST /books/:book_id/reviews` with the fields `stars` and `text`. The review must be connected to the book from the address.

### Solution

```ruby
class ReviewsController < ApplicationController
  def create
    @book = Book.find(params[:book_id])
    @review = @book.reviews.new(params.expect(review: [:stars, :text]))
    if @review.save
      redirect_to @book, notice: "Thank you"
    else
      render "books/show", status: :unprocessable_content
    end
  end
end
```

`@book.reviews.new` sets `book_id`, so the form does not need to send it, and nobody can change it. The page `books/show` gets the variables `@book` and `@review`, which it needs to show the errors.

### Key points

- `resources` creates seven routes and names for links.
- Redirect after success, and render with 422 after a failure.
- Allow form fields by name with `expect` or `permit`, and set owners and roles in code.
- `render` and `redirect_to` do not stop the method.

### Questions

Question: Why must a controller list the allowed form fields before it saves them?
Answer: The user controls everything in the request and can add fields that the form does not show, such as an admin flag. Listing the allowed fields drops all others.

Question: What is the difference between render and redirect_to?
Answer: render builds the page in the same request, with the variables of the current action. redirect_to tells the browser to send a new request to another address, so all variables are gone. Use redirect after a successful change and render to show a form with errors.

Question: You get a DoubleRenderError. What happened?
Answer: The action called render or redirect_to twice, because neither ends the method. Often a redirect in a condition is followed by the normal render. Return after the first one, or use if and else.

## Views, partials and forms
The controller has the data. Now it must become HTML. Rails uses **ERB** by default: HTML files with small pieces of Ruby inside.

```erb
<%# app/views/books/index.html.erb %>
<h1>Books</h1>

<% if @books.empty? %>
  <p>No books yet.</p>
<% end %>

<ul>
  <%= render partial: "book", collection: @books %>
</ul>

<%= link_to "Add a book", new_book_path %>
```

- `<%= ... %>` runs Ruby and prints the result. `<% ... %>` only runs it. A page that stays empty often has the wrong one of the two.
- Printed values are **escaped**, so HTML from users appears as text. This protects against cross-site scripting. `raw` and `html_safe` switch the protection off. Never use them on text from users. If users may use some HTML, call `sanitize`, which keeps only harmless tags.

### Partials

A **partial** is a piece of a page in its own file. Its name starts with an underscore:

```erb
<%# app/views/books/_book.html.erb %>
<li id="<%= dom_id(book) %>">
  <%= link_to book.title, book %>
  <small><%= pluralize(book.pages, "page") %></small>
</li>
```

`render partial: "book", collection: @books` renders it once for each item. The short form `render @books` does the same by convention. This is also faster than a loop with `render` inside. Give a partial everything as local variables, `render "summary", book: @book`, and do not let it use instance variables. Then it can be used anywhere.

`dom_id(book)` gives `book_5`. Turbo uses such ids, as a later lesson shows.

### Layout

The layout surrounds each page. `<%= yield %>` marks the place of the page. A page can send content to other places with `content_for`:

```erb
<%# in the page %>
<% content_for :title, @book.title %>

<%# in layouts/application.html.erb %>
<title><%= content_for(:title) || "Library" %></title>
<body>
  <p class="notice"><%= notice %></p>
  <%= yield %>
</body>
```

`notice` and `alert` are messages of the **flash**, which lives until the next request. `redirect_to @book, notice: "Saved"` sets it. When you render without a redirect, use `flash.now[:alert] = "..."`, or the message appears a second time on the next page.

### Forms

```erb
<%= form_with model: @book do |form| %>
  <% if @book.errors.any? %>
    <ul>
      <% @book.errors.full_messages.each do |message| %>
        <li><%= message %></li>
      <% end %>
    </ul>
  <% end %>

  <%= form.label :title %>
  <%= form.text_field :title, required: true %>

  <%= form.label :author_id, "Author" %>
  <%= form.collection_select :author_id, Author.order(:name), :id, :name %>

  <%= form.submit %>
<% end %>
```

`form_with model: @book` looks at the object. If it is new, the form sends POST to `/books`. If it exists, the form sends PATCH to `/books/5`. The fields are filled with the present values and named `book[title]`, which is what `params.expect(book: [...])` reads. Rails also adds the hidden **CSRF token**, a secret that shows that the form came from your own site.

For a search, use GET without a model: `form_with url: books_path, method: :get`.

### Helpers

Helpers are methods for views. Many exist: `number_to_currency`, `time_ago_in_words`, `truncate`, `image_tag`, `l(date)` for local formats. Your own go into `app/helpers`:

```ruby
module BooksHelper
  def reading_time(book)
    hours = (book.pages / 40.0).ceil
    "about #{pluralize(hours, 'hour')}"
  end
end
```

A view should not run queries or make decisions of the business. `Book.where(...)` in a view is hard to find and often runs many times. Prepare data in the controller, and put questions about a book, such as `book.overdue?`, into the model. For pieces with much logic, some teams use the gem `view_component`, which gives each piece a Ruby class with tests.

### CSS and JavaScript

Files in `app/assets` get a fingerprint in their name in production, for example `application-1a2b3c.css`, so browsers can keep them forever and still notice changes. Refer to them only with helpers such as `stylesheet_link_tag` and `image_tag`. By default, Rails loads JavaScript modules with an **import map**, so no Node.js build is needed. Projects with a large JavaScript front end add a bundler.

### Exercise

Show a list of `@reviews` on the page of a book with a partial. Each review shows `stars` as that many `*` and its text. If there are none, show "No reviews yet."

### Solution

```erb
<%# app/views/reviews/_review.html.erb %>
<article id="<%= dom_id(review) %>">
  <strong><%= "*" * review.stars %></strong>
  <p><%= review.text %></p>
</article>

<%# in books/show.html.erb %>
<%= render(@reviews) || "No reviews yet." %>
```

`render` with an empty collection returns nil, so the text after `||` is shown. The text of the review is escaped without any work from you.

### Key points

- `<%= %>` prints and escapes, and `<% %>` only runs.
- Never call `html_safe` or `raw` on text from users.
- `form_with model:` chooses the address, the method and the field names.
- Keep queries out of views, and pass local variables to partials.

### Questions

Question: How does form_with know whether to create or update?
Answer: It asks the object whether it is already saved. A new record gives a POST form to the collection address, and an existing one gives a PATCH form to the address of the record. The fields are named after the model.

Question: What is the difference between flash and flash.now?
Answer: flash keeps the message for the next request, which suits a redirect. flash.now shows it only in the current one, which suits a render. With plain flash and a render, the message would appear again on the next page.

Question: When is html_safe dangerous?
Answer: It marks a string as trusted, so Rails prints it without escaping. If the string contains input from a user, a script in it runs in the browser of every visitor. Use sanitize for text that may contain some HTML.
