---
title: Going further
level: intermediate
---

## Preloading stops N+1 queries
If you list 30 posts and show the author of each, Rails loads each author with its own query. This is the N+1 problem: one query for the list and one more for every row. `includes(:author)` loads all needed authors ahead of time, usually in one extra query. When you also filter on the related table, Rails can use a single join instead. `joins` alone does not load the related objects. It only lets you filter by them.

Calling `where` or `order` on a loaded association sends a new query, so the preloading is wasted. Sort the loaded records in Ruby, or define an association with the order you need. With `strict_loading`, Rails raises an error on lazy loading, so tests find the problem early.

```ruby
posts = Post.includes(:author, :tags)
            .where(published: true)
            .order(created_at: :desc)
            .limit(30)

posts.each do |post|
  render_row(post.title, post.author.name, post.tags.map(&:name))
end
```

### Key points

- joins adds the table to the SQL so you can filter by it, but it does not load the author objects.

### Questions

Question: You used joins to get the authors, but the log still shows one author query per post. Why?
Answer: joins adds the table to the SQL so you can filter by it, but it does not load the author objects. Use includes or preload to load them for all posts at once.

## Validations need database constraints
Validations in a model check a record before it is saved and give friendly messages. But they run in Ruby, and some methods skip them, such as `update_all` and `insert_all`. The uniqueness check has a further weakness. It first asks the database if the value exists and then inserts. Two requests at the same moment can both get the answer no and both insert.

Only the database can really prevent this, with a unique index. Use both: the validation for a clear message, and the index for safety. Then handle the rare `ActiveRecord::RecordNotUnique` error. The same thinking applies to `null: false` and foreign keys, since other programs may write to the tables too.

```ruby
class AddUniqueIndexToUsersEmail < ActiveRecord::Migration[8.0]
  def change
    add_index :users, :email, unique: true
  end
end

class User < ApplicationRecord
  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, presence: true, uniqueness: true
end
```

### Key points

- Two requests can check at the same time, both find no match, and both insert.

### Questions

Question: Your model validates that emails are unique, yet the table has two rows with the same email. How is that possible?
Answer: Two requests can check at the same time, both find no match, and both insert. Some methods also skip validations. A unique index in the database is the only safe protection.
