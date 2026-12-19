//! Read-only previews of the first rows of CSV, SQLite and Parquet files.

use crate::models::FmError;
use parquet::basic::ConvertedType;
use parquet::file::reader::{FileReader, SerializedFileReader};
use parquet::record::Field;
use rusqlite::{types::ValueRef, Connection, OpenFlags};
use serde::Serialize;
use std::fs::File;
use std::io::{Read, Seek};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const MAX_ROWS: usize = 10_000;
/// Keeps very wide tables from sending too much at once.
const MAX_CELLS: usize = 200_000;
const MAX_CELL_CHARS: usize = 500;
/// An unclosed quote can make the rest of a CSV file one record.
const MAX_CSV_BYTES: u64 = 64 * 1024 * 1024;
/// A view in a database can run any query, including an endless one.
const SQLITE_TIME_LIMIT: Duration = Duration::from_secs(10);

#[derive(Debug, Serialize)]
pub struct TableColumn {
    name: String,
    kind: String,
}

#[derive(Debug, Serialize)]
pub struct TablePreview {
    /// Tables and views in the file; empty for single-table formats.
    tables: Vec<String>,
    table: Option<String>,
    columns: Vec<TableColumn>,
    rows: Vec<Vec<Option<String>>>,
    total_rows: Option<u64>,
    /// There are more rows than `rows` holds.
    truncated: bool,
}

#[tauri::command(async)]
pub fn preview_table(path: String, table: Option<String>) -> Result<TablePreview, FmError> {
    let path = PathBuf::from(path);
    let extension = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    match extension.as_str() {
        "csv" | "tsv" => preview_csv(&path, extension == "tsv"),
        "parquet" => std::panic::catch_unwind(|| preview_parquet(&path))
            .unwrap_or_else(|_| Err(FmError::Other("Damaged Parquet file".into()))),
        _ => preview_sqlite(&path, table),
    }
}

fn row_limit(columns: usize) -> usize {
    (MAX_CELLS / columns.max(1)).clamp(100, MAX_ROWS)
}

fn cell(text: &str) -> String {
    match text.char_indices().nth(MAX_CELL_CHARS) {
        Some((end, _)) => format!("{}…", &text[..end]),
        None => text.to_string(),
    }
}

// ── CSV ─────────────────────────────────────────────────────────────────────

fn delimiter(sample: &[u8]) -> u8 {
    let line = sample.split(|b| *b == b'\n').next().unwrap_or_default();
    let count = |d: u8| line.iter().filter(|b| **b == d).count();
    // `max_by_key` keeps the last of equals, so the comma wins a tie.
    *b"|\t;,".iter().max_by_key(|d| count(**d)).unwrap_or(&b',')
}

fn preview_csv(path: &Path, tabs: bool) -> Result<TablePreview, FmError> {
    let mut file = File::open(path)?;
    let size = file.metadata()?.len();
    let mut sample = Vec::new();
    file.by_ref().take(64 * 1024).read_to_end(&mut sample)?;
    file.rewind()?;

    let mut reader = csv::ReaderBuilder::new()
        .delimiter(if tabs { b'\t' } else { delimiter(&sample) })
        .flexible(true)
        .from_reader(file.take(MAX_CSV_BYTES));
    let csv_error = |e: csv::Error| FmError::Other(format!("Could not read CSV: {e}"));
    let text = |field: &[u8]| cell(&String::from_utf8_lossy(field));

    let mut names: Vec<String> = reader.byte_headers().map_err(csv_error)?.iter().map(text).collect();
    let limit = row_limit(names.len());
    let mut rows = Vec::new();
    let mut record = csv::ByteRecord::new();
    let mut truncated = false;
    while reader.read_byte_record(&mut record).map_err(csv_error)? {
        if rows.len() == limit {
            truncated = true;
            break;
        }
        rows.push(record.iter().map(|field| Some(text(field))).collect::<Vec<_>>());
    }
    let widest = rows.iter().map(Vec::len).max().unwrap_or(0);
    for number in names.len() + 1..=widest {
        names.push(format!("Column {number}"));
    }

    let truncated = truncated || size > MAX_CSV_BYTES;
    Ok(TablePreview {
        tables: Vec::new(),
        table: None,
        columns: names
            .into_iter()
            .map(|name| TableColumn { name, kind: String::new() })
            .collect(),
        total_rows: (!truncated).then_some(rows.len() as u64),
        rows,
        truncated,
    })
}

// ── SQLite ──────────────────────────────────────────────────────────────────

fn open_sqlite(path: &Path) -> rusqlite::Result<Connection> {
    // Without a write-ahead log, "immutable" keeps SQLite from creating one beside
    // the file. With one, its newer rows should be shown.
    let mut wal = path.as_os_str().to_owned();
    wal.push("-wal");
    let immutable = i32::from(!Path::new(&wal).exists());
    let uri = format!(
        "file:{}?mode=ro&immutable={immutable}",
        urlencoding::encode_binary(std::os::unix::ffi::OsStrExt::as_bytes(path.as_os_str()))
    );
    let mut db = Connection::open_with_flags(
        uri,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI,
    )?;
    db.execute_batch("PRAGMA trusted_schema = OFF; PRAGMA query_only = ON;")?;
    let start = Instant::now();
    db.progress_handler(10_000, Some(move || start.elapsed() > SQLITE_TIME_LIMIT))?;
    Ok(db)
}

fn preview_sqlite(path: &Path, table: Option<String>) -> Result<TablePreview, FmError> {
    let mut magic = [0u8; 16];
    if File::open(path)?.read_exact(&mut magic).is_err() || &magic != b"SQLite format 3\0" {
        return Err(FmError::Other("Not a SQLite database".into()));
    }
    read_sqlite(path, table).map_err(|e| FmError::Other(format!("Could not read database: {e}")))
}

fn read_sqlite(path: &Path, table: Option<String>) -> rusqlite::Result<TablePreview> {
    let db = open_sqlite(path)?;
    let tables: Vec<String> = db
        .prepare(
            "SELECT name FROM sqlite_schema WHERE type IN ('table', 'view')
             AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY type, name COLLATE NOCASE",
        )?
        .query_map([], |row| row.get(0))?
        .collect::<Result<_, _>>()?;
    let Some(table) = table.or_else(|| tables.first().cloned()) else {
        return Ok(TablePreview {
            tables,
            table: None,
            columns: Vec::new(),
            rows: Vec::new(),
            total_rows: Some(0),
            truncated: false,
        });
    };

    let quoted = format!("\"{}\"", table.replace('"', "\"\""));
    let mut statement = db.prepare(&format!("SELECT * FROM {quoted}"))?;
    let columns: Vec<TableColumn> = statement
        .columns()
        .map(|column| TableColumn {
            name: column.name().to_string(),
            kind: column.decl_type().unwrap_or_default().to_string(),
        })
        .collect();

    let limit = row_limit(columns.len());
    let mut rows = Vec::new();
    let mut truncated = false;
    let mut query = statement.query([])?;
    while let Some(row) = query.next()? {
        if rows.len() == limit {
            truncated = true;
            break;
        }
        let mut cells = Vec::with_capacity(columns.len());
        for index in 0..columns.len() {
            cells.push(match row.get_ref(index)? {
                ValueRef::Null => None,
                ValueRef::Integer(value) => Some(value.to_string()),
                ValueRef::Real(value) => Some(value.to_string()),
                ValueRef::Text(value) => Some(cell(&String::from_utf8_lossy(value))),
                ValueRef::Blob(value) => Some(format!("<{} bytes>", value.len())),
            });
        }
        rows.push(cells);
    }

    let total_rows = if truncated {
        // Optional: counting a huge table may hit the time limit.
        db.query_row(&format!("SELECT count(*) FROM {quoted}"), [], |row| row.get::<_, i64>(0))
            .ok()
            .and_then(|count| u64::try_from(count).ok())
    } else {
        Some(rows.len() as u64)
    };
    Ok(TablePreview {
        tables,
        table: Some(table),
        columns,
        rows,
        total_rows,
        truncated,
    })
}

// ── Parquet ─────────────────────────────────────────────────────────────────

fn preview_parquet(path: &Path) -> Result<TablePreview, FmError> {
    let parquet_error = |e| FmError::Other(format!("Could not read Parquet file: {e}"));
    let reader = SerializedFileReader::new(File::open(path)?).map_err(parquet_error)?;
    let metadata = reader.metadata().file_metadata();
    let total = u64::try_from(metadata.num_rows()).unwrap_or(0);
    let columns: Vec<TableColumn> = metadata
        .schema()
        .get_fields()
        .iter()
        .map(|field| TableColumn {
            name: field.name().to_string(),
            kind: match field.get_basic_info().converted_type() {
                ConvertedType::NONE if field.is_primitive() => field.get_physical_type().to_string(),
                ConvertedType::NONE => "STRUCT".into(),
                kind => kind.to_string(),
            },
        })
        .collect();

    let limit = row_limit(columns.len());
    let mut rows = Vec::new();
    for row in reader.get_row_iter(None).map_err(parquet_error)?.take(limit) {
        let row = row.map_err(parquet_error)?;
        rows.push(
            row.get_column_iter()
                .map(|(_, field)| match field {
                    Field::Null => None,
                    Field::Str(value) => Some(cell(value)),
                    Field::Bytes(value) => Some(format!("<{} bytes>", value.len())),
                    other => Some(cell(&other.to_string())),
                })
                .collect::<Vec<_>>(),
        );
    }
    Ok(TablePreview {
        tables: Vec::new(),
        table: None,
        columns,
        truncated: total > rows.len() as u64,
        rows,
        total_rows: Some(total),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use parquet::basic::Compression;
    use parquet::data_type::{ByteArray, ByteArrayType, Int64Type};
    use parquet::file::properties::WriterProperties;
    use parquet::file::writer::SerializedFileWriter;
    use std::sync::Arc;

    fn preview(path: &Path, table: Option<&str>) -> Result<TablePreview, FmError> {
        preview_table(path.to_string_lossy().into_owned(), table.map(Into::into))
    }

    fn names(preview: &TablePreview) -> Vec<&str> {
        preview.columns.iter().map(|c| c.name.as_str()).collect()
    }

    fn row(preview: &TablePreview, index: usize) -> Vec<Option<&str>> {
        preview.rows[index].iter().map(Option::as_deref).collect()
    }

    #[test]
    fn csv_detects_separators_and_keeps_quotes_uneven_rows_and_bad_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.csv");
        std::fs::write(&path, b"\xEF\xBB\xBFname;note\n\"a;b\";\"two\nlines\"\nc;d;extra\n\xFF\n").unwrap();
        let table = preview(&path, None).unwrap();
        assert_eq!(names(&table), ["name", "note", "Column 3"]);
        assert_eq!(row(&table, 0), [Some("a;b"), Some("two\nlines")]);
        assert_eq!(row(&table, 1), [Some("c"), Some("d"), Some("extra")]);
        assert_eq!(row(&table, 2), [Some("\u{FFFD}")]);
        assert_eq!((table.total_rows, table.truncated), (Some(3), false));

        let path = dir.path().join("a.TSV");
        std::fs::write(&path, "a,b\tc\n1\t2\n").unwrap();
        assert_eq!(names(&preview(&path, None).unwrap()), ["a,b", "c"]);

        std::fs::write(dir.path().join("empty.csv"), "").unwrap();
        assert!(preview(&dir.path().join("empty.csv"), None).unwrap().rows.is_empty());
    }

    #[test]
    fn large_tables_and_cells_are_cut() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("big.csv");
        std::fs::write(&path, format!("a\n{}\n{}", "ż".repeat(600), "1\n".repeat(MAX_ROWS))).unwrap();
        let table = preview(&path, None).unwrap();
        assert_eq!((table.rows.len(), table.truncated, table.total_rows), (MAX_ROWS, true, None));
        assert_eq!(table.rows[0][0].as_ref().unwrap().chars().count(), MAX_CELL_CHARS + 1);
        assert_eq!(row_limit(1_000_000), 100);
    }

    #[test]
    fn sqlite_reads_tables_and_views_without_touching_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("we?ird %20#.db");
        let db = Connection::open(&path).unwrap();
        db.execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE TABLE \"odd \"\"name\" (id INTEGER, note TEXT, data BLOB, score REAL);
             INSERT INTO \"odd \"\"name\" VALUES (1, 'żółć', x'0102', 1.5), (2, NULL, NULL, NULL);
             CREATE TABLE sqliteish (x);
             CREATE VIEW endless AS WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT max(i) FROM n;",
        )
        .unwrap();
        // Rows still in the write-ahead log are visible while it is in use.
        assert_eq!(preview(&path, None).unwrap().rows.len(), 2);
        drop(db);
        let files = || std::fs::read_dir(dir.path()).unwrap().count();
        assert_eq!(files(), 1);

        let table = preview(&path, None).unwrap();
        assert_eq!(table.tables, ["odd \"name", "sqliteish", "endless"]);
        assert_eq!(names(&table), ["id", "note", "data", "score"]);
        assert_eq!(table.columns[0].kind, "INTEGER");
        assert_eq!(row(&table, 0), [Some("1"), Some("żółć"), Some("<2 bytes>"), Some("1.5")]);
        assert_eq!(row(&table, 1), [Some("2"), None, None, None]);
        assert!(preview(&path, Some("sqliteish")).unwrap().rows.is_empty());
        assert!(preview(&path, Some("missing")).is_err());
        assert_eq!(files(), 1);

        let fake = dir.path().join("fake.db");
        std::fs::write(&fake, "just text, not a database").unwrap();
        assert!(preview(&fake, None).unwrap_err().to_string().contains("Not a SQLite"));
    }

    #[test]
    fn parquet_reads_types_nulls_and_rejects_damage() {
        let dir = tempfile::tempdir().unwrap();
        for (name, compression) in [
            ("plain", Compression::UNCOMPRESSED),
            ("snappy", Compression::SNAPPY),
            ("gzip", Compression::GZIP(Default::default())),
            ("zstd", Compression::ZSTD(Default::default())),
        ] {
            let path = dir.path().join(format!("{name}.parquet"));
            let schema = parquet::schema::parser::parse_message_type(
                "message m { REQUIRED INT64 id; OPTIONAL BYTE_ARRAY name (UTF8); }",
            )
            .unwrap();
            let properties = WriterProperties::builder().set_compression(compression).build();
            let mut writer = SerializedFileWriter::new(
                File::create(&path).unwrap(),
                Arc::new(schema),
                Arc::new(properties),
            )
            .unwrap();
            let mut group = writer.next_row_group().unwrap();
            let mut column = group.next_column().unwrap().unwrap();
            column.typed::<Int64Type>().write_batch(&[7, 8], None, None).unwrap();
            column.close().unwrap();
            let mut column = group.next_column().unwrap().unwrap();
            column
                .typed::<ByteArrayType>()
                .write_batch(&[ByteArray::from("żółć")], Some(&[1, 0]), None)
                .unwrap();
            column.close().unwrap();
            group.close().unwrap();
            writer.close().unwrap();

            let table = preview(&path, None).unwrap();
            assert_eq!(names(&table), ["id", "name"]);
            assert_eq!((table.columns[0].kind.as_str(), table.columns[1].kind.as_str()), ("INT64", "UTF8"));
            assert_eq!(row(&table, 0), [Some("7"), Some("żółć")]);
            assert_eq!(row(&table, 1), [Some("8"), None]);
            assert_eq!((table.total_rows, table.truncated), (Some(2), false));

            let mut bytes = std::fs::read(&path).unwrap();
            bytes.truncate(bytes.len() / 2);
            std::fs::write(&path, bytes).unwrap();
            assert!(preview(&path, None).is_err());
        }
    }
}
