---
title: The basics
level: basic
---

## Conventions connect the parts of a request
Rails splits an app into models for data, views for output and controllers in between. It relies on naming conventions, so you write little configuration. `resources :articles` creates the usual routes. A request to `/articles/5` goes to the `show` method of `ArticlesController`, which by default renders `articles/show.html.erb`. Instance variables such as `@article` are passed to the view.

Input from forms must be filtered. You name the allowed fields with `params.expect` or, in older code, `params.require(...).permit(...)`. Otherwise a user could add a field such as `admin` to the form and set it.

```ruby
class ArticlesController < ApplicationController
  def show
    @article = Article.find(params[:id])
  end

  def create
    @article = Article.new(article_params)
    if @article.save
      redirect_to @article
    else
      render :new, status: :unprocessable_content
    end
  end

  private

  def article_params
    params.expect(article: [:title, :body])
  end
end
```

### Key points

- The user controls everything in the request and can add fields that the form does not show, such as an admin flag.

### Questions

Question: Why must a controller list the allowed form fields before it saves them?
Answer: The user controls everything in the request and can add fields that the form does not show, such as an admin flag. Listing the allowed fields drops all others.

## Active Record and migrations
Active Record maps a class to a table. `Book` uses the table `books`, and each column becomes a method on the object. Associations describe relations: `belongs_to` goes on the side that holds the foreign key, and `has_many` on the other side. You change the table with a migration, a small Ruby file with a version number. `bin/rails db:migrate` runs the new ones and updates the schema file, which you commit. Do not edit a migration that has already run on another machine. Write a new one. Queries such as `where` can be chained, and they run only when you use the result.

```ruby
class CreateBooks < ActiveRecord::Migration[8.0]
  def change
    create_table :books do |t|
      t.string :title, null: false
      t.references :author, null: false, foreign_key: true
      t.timestamps
    end
  end
end

class Author < ApplicationRecord
  has_many :books, dependent: :destroy
end

class Book < ApplicationRecord
  belongs_to :author
end
```

### Key points

- The model whose table holds the foreign key gets belongs_to.

### Questions

Question: How do you know which of two related models gets belongs_to?
Answer: The model whose table holds the foreign key gets belongs_to. Here books has the author_id column, so Book belongs to an author and Author has many books.
