# Table viewer

Open or view (F3) a `.csv`, `.tsv`, `.parquet`, `.sqlite`, `.sqlite3`, `.db` or `.db3` file to see it as a table. This works for local files, and for S3, SFTP and archived files after they are downloaded or extracted for viewing.

- Click a column header to sort ascending, then descending, then back to file order. Columns holding only numbers sort by value; empty cells stay last.
- Press `/` or Cmd+F to filter rows. Esc clears the filter, then closes the viewer.
- For databases, choose a table or view from the list at the top.
- **View as text** shows a CSV or TSV file as plain text.

## Limits

- At most 10,000 rows are loaded, fewer for tables with more than 20 columns. Sorting and filtering cover only the loaded rows; the header says when there are more.
- Cells are cut at 500 characters. Binary values show only their size.
- A database query stops after 10 seconds.
- The first CSV line is always used as the header. The separator (comma, semicolon, tab or `|`) is detected from that line, and text is read as UTF-8.

Files are opened read-only. Encrypted databases are not supported.
