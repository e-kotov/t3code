package com.margelo.nitro.app.t3markdown

import android.text.SpannableString
import android.text.Spanned
import android.text.style.BackgroundColorSpan

internal data class CitedTableCell(val row: Int, val column: Int)

internal class MarkdownCitation(
  private val text: String,
  private val prefix: String,
  private val suffix: String,
  private val color: Int,
) {
  fun highlight(segments: List<MarkdownSegment>): List<MarkdownSegment> {
    val quote = normalize(text)
    if (quote.isBlank()) return segments
    val rendered = buildString {
      for (segment in segments) {
        when (segment) {
          is TextSegment -> append(segment.text).append('\n')
          is CodeSegment -> append(segment.text).append('\n')
          is TableSegment -> segment.rows.forEach { row ->
            row.forEach { cell -> append(cell).append('\n') }
          }
        }
      }
    }
    val rawOffsets = IntArray(rendered.length)
    val normalized = buildString {
      for ((index, char) in rendered.withIndex()) {
        val space = char.isWhitespace()
        if (space && lastOrNull() == ' ') continue
        rawOffsets[length] = index
        append(if (space) ' ' else char)
      }
    }
    val match = locate(normalized, quote) ?: return segments
    val start = rawOffsets[match]
    val afterQuote = match + quote.length
    val end = if (afterQuote < normalized.length) rawOffsets[afterQuote] else rendered.length

    var offset = 0
    fun mark(value: CharSequence): CharSequence {
      val first = maxOf(0, start - offset)
      val last = minOf(value.length, end - offset)
      offset += value.length + 1
      if (first >= last) return value
      return SpannableString(value).apply {
        setSpan(BackgroundColorSpan(color), first, last, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      }
    }
    var tableToRevealFound = false
    return segments.map { segment ->
      val highlighted = when (segment) {
        is TextSegment -> {
          val next = mark(segment.text)
          if (next === segment.text) segment else TextSegment(next, segment.blockImages)
        }
        is CodeSegment -> {
          val next = mark(segment.text)
          if (next === segment.text) segment else segment.withText(next)
        }
        is TableSegment -> {
          var firstCell: CitedTableCell? = null
          val rows = segment.rows.mapIndexed { row, cells ->
            cells.mapIndexed { column, cell ->
              mark(cell).also {
                if (firstCell == null && it !== cell) firstCell = CitedTableCell(row, column)
              }
            }
          }
          firstCell?.let {
            val reveal = if (tableToRevealFound) null else it
            tableToRevealFound = true
            segment.withCitedRows(rows, reveal)
          } ?: segment
        }
      }
      if (highlighted !== segment) {
        highlighted.marginTop = segment.marginTop
        highlighted.barsAbove = segment.barsAbove
        highlighted.linkStamp = segment.linkStamp
      }
      highlighted
    }
  }

  private fun locate(source: String, quote: String): Int? {
    val before = normalize(prefix)
    val after = normalize(suffix)
    var match: Int? = null
    var only = -1
    var count = 0
    var start = source.indexOf(quote)
    while (start >= 0) {
      count++
      only = start
      if (
        start >= before.length &&
        source.startsWith(before, start - before.length) &&
        source.startsWith(after, start + quote.length)
      ) {
        if (match != null) return null
        match = start
      }
      start = source.indexOf(quote, start + 1)
    }
    return match ?: only.takeIf { count == 1 }
  }

  private fun normalize(value: String): String = buildString {
    for (char in value) {
      if (!char.isWhitespace()) append(char)
      else if (lastOrNull() != ' ') append(' ')
    }
  }
}
