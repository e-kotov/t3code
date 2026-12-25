package com.margelo.nitro.app.t3markdown

import android.text.SpannableString
import android.text.Spanned
import android.text.style.BackgroundColorSpan

/** Marks only layout-only styling characters, not user-authored text. */
internal class CitationTextOmission

internal class CitationTextProjection(
  val text: String,
  private val origins: IntArray? = null,
) {
  fun visualOffset(index: Int): Int = origins?.get(index) ?: index

  fun canonicalBoundary(visual: Int): Int {
    val offsets = origins ?: return visual
    val index = offsets.binarySearch(visual, toIndex = text.length)
    return if (index >= 0) index else -index - 1
  }
}

/** Ignore exact decoration spans without stripping literal U+FFFC or any authored spaces. */
internal fun projectCitationText(value: CharSequence): CitationTextProjection {
  val spanned = value as? Spanned ?: return CitationTextProjection(value.toString())
  val omitted = spanned.getSpans(0, value.length, CitationTextOmission::class.java)
  val images = spanned.getSpans(0, value.length, MarkdownImageSpan::class.java)
  if (omitted.isEmpty() && images.isEmpty()) return CitationTextProjection(value.toString())
  val skip = BooleanArray(value.length)
  fun skipSpan(span: Any) {
    for (index in spanned.getSpanStart(span).coerceAtLeast(0) until spanned.getSpanEnd(span)) {
      skip[index] = true
    }
  }
  omitted.forEach(::skipSpan)
  images.forEach(::skipSpan)
  val origins = IntArray(value.length)
  val text = buildString {
    for (index in value.indices) {
      if (skip[index]) continue
      origins[length] = index
      append(value[index])
    }
  }
  return CitationTextProjection(text, origins)
}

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
    val cells = segments.flatMap { segment ->
      when (segment) {
        is TextSegment -> listOf(segment.text)
        is MathSegment -> listOf(segment.formula.source)
        is CodeSegment -> listOf(segment.text)
        is TableSegment -> segment.rows.flatten()
      }
    }
    val rawOffsets = IntArray(cells.sumOf { it.length + 1 })
    var rawOffset = 0
    val normalized = buildString {
      for (cell in cells) {
        val projection = projectCitationText(cell)
        if (projection.text.isNotEmpty() && isNotEmpty() && last() != ' ') {
          rawOffsets[length] = rawOffset - 1
          append(' ')
        }
        for ((index, char) in projection.text.withIndex()) {
          val space = char.isWhitespace()
          if (space && (isEmpty() || last() == ' ')) continue
          rawOffsets[length] = rawOffset + projection.visualOffset(index)
          append(if (space) ' ' else char)
        }
        rawOffset += cell.length + 1
      }
    }.trimEnd(' ')
    val match = locate(normalized, quote) ?: return segments
    val start = rawOffsets[match]
    val end = rawOffsets[match + quote.length - 1] + 1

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
          if (next === segment.text) segment else TextSegment(next, segment.blockImages, segment.hasMath)
        }
        is MathSegment -> {
          offset += segment.formula.source.length + 1
          segment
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
    var start = source.indexOf(quote)
    while (start >= 0) {
      val end = start + quote.length
      if (
        (if (before.isEmpty()) start == 0 else
          start >= before.length && source.startsWith(before, start - before.length)) &&
        (if (after.isEmpty()) end == source.length else source.startsWith(after, end))
      ) {
        if (match != null) return null
        match = start
      }
      start = source.indexOf(quote, start + 1)
    }
    // A match without context can be a different cell if native rendering changed the source.
    return match
  }

  private fun normalize(value: String): String = buildString {
    for (char in value) {
      if (!char.isWhitespace()) append(char)
      else if (lastOrNull() != ' ') append(' ')
    }
  }
}
