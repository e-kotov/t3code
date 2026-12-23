package com.margelo.nitro.app.t3markdown

import android.content.ClipData
import android.content.ClipboardManager
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.text.StaticLayout
import android.view.ActionMode
import android.view.HapticFeedbackConstants
import android.view.Menu
import android.view.MenuItem
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import java.text.BreakIterator
import kotlin.math.abs
import kotlin.math.roundToInt

internal data class MarkdownTableCell(
  val row: Int,
  val column: Int,
  val left: Int,
  val top: Int,
  val layout: StaticLayout,
) {
  fun offsetAt(x: Float, y: Float): Int {
    val line = layout.getLineForVertical((y - top).toInt())
    return layout.getOffsetForHorizontal(line, x - left)
  }
}

/** A range in the same row-major, newline-separated text that the citation model renders. */
private class TableText(grid: TableGrid) {
  class Entry(val cell: MarkdownTableCell, val start: Int) {
    val end = start + cell.layout.text.length
  }

  val entries = mutableListOf<Entry>()
  val text = buildString {
    val inset = (grid.border / 2f).roundToInt()
    var top = inset + grid.padV
    for (row in grid.rowHeights.indices) {
      var left = inset + grid.padH
      for (column in grid.columnWidths.indices) {
        val layout = grid.cells[row][column]
        if (layout != null && layout.text.isNotEmpty()) {
          if (isNotEmpty()) append('\n')
          entries.add(Entry(MarkdownTableCell(row, column, left, top, layout), length))
          append(layout.text)
        }
        left += grid.columnWidths[column]
      }
      top += grid.rowHeights[row]
    }
  }

  fun entryFor(cell: MarkdownTableCell): Entry =
    entries.first { it.cell.row == cell.row && it.cell.column == cell.column }

  fun selection(start: Int, end: Int): TableRange? {
    val first = entries.indexOfFirst { it.end > start }
    val last = entries.indexOfLast { it.start < end }
    if (first < 0 || last < first || start >= end) return null
    // A drag ending at the start of the next cell should not append a separator.
    return TableRange(this, first, last, maxOf(start, entries[first].start), minOf(end, entries[last].end))
  }
}

private class TableRange(
  val table: TableText,
  val first: Int,
  val last: Int,
  val start: Int,
  val end: Int,
) {
  val startCell = table.entries[first]
  val endCell = table.entries[last]

  fun citation(index: Int, count: Int): MarkdownTableSelection? {
    var firstCell: MarkdownTableCell? = null
    var canonicalStart = 0
    var canonicalEnd = 0
    val text = buildString {
      for (i in first..last) {
        val entry = table.entries[i]
        val projection = projectCitationText(entry.cell.layout.text)
        val start = projection.canonicalBoundary(maxOf(0, this@TableRange.start - entry.start))
        val end = projection.canonicalBoundary(minOf(entry.cell.layout.text.length, this@TableRange.end - entry.start))
        if (start >= end) continue
        if (firstCell == null) {
          firstCell = entry.cell
          canonicalStart = start
        } else {
          append('\n')
        }
        canonicalEnd = length + end
        append(projection.text)
      }
    }
    val cell = firstCell ?: return null
    return MarkdownTableSelection(
      index.toDouble(),
      count.toDouble(),
      cell.row.toDouble(),
      cell.column.toDouble(),
      text,
      canonicalStart.toDouble(),
      canonicalEnd.toDouble(),
    )
  }
}

/** Draw selection on the original layouts so a drag can continue through every cell of a table. */
internal class MarkdownTableSelectionView(
  private val host: View,
  private val cellAt: (Float, Float) -> MarkdownTableCell?,
) {
  private val density = host.resources.displayMetrics.density
  private val slop = ViewConfiguration.get(host.context).scaledTouchSlop
  private val radius = 7f * density
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val path = Path()
  private val startHandle = Rect()
  private val endHandle = Rect()
  private var range: TableRange? = null
  private var mode: ActionMode? = null
  private var pendingPress: Runnable? = null
  private var downX = 0f
  private var downY = 0f
  private var moved = false
  private var anchorStart = 0
  private var anchorEnd = 0
  private var dragX = 0f
  private var dragY = 0f
  private var dragging = false
  private val location = IntArray(2)
  private val visible = Rect()
  private var rawX = 0f
  private var rawY = 0f

  fun onTouch(
    event: MotionEvent,
    grid: TableGrid,
    callbacks: MarkdownCallbacks,
    tableIndex: Int,
    tableCount: Int,
  ): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        downX = event.x
        downY = event.y
        moved = false
        if (grabHandle()) return true
        clear()
        val cell = cellAt(downX, downY) ?: return false
        val press = Runnable {
          pendingPress = null
          val table = TableText(grid)
          val entry = table.entryFor(cell)
          val text = cell.layout.text.toString()
          var offset = cell.offsetAt(downX, downY).coerceIn(0, text.lastIndex)
          // A press on the trailing half of a glyph lands on the caret after it.
          if (offset > 0 && text[offset].isWhitespace() && !text[offset - 1].isWhitespace()) offset--
          val words = BreakIterator.getWordInstance().apply { setText(text) }
          anchorStart = entry.start + words.preceding(offset + 1)
          anchorEnd = entry.start + words.following(offset)
          range = table.selection(anchorStart, anchorEnd) ?: return@Runnable
          beginDrag(0f, 0f)
          host.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
          host.invalidate()
        }
        pendingPress = press
        host.postDelayed(press, ViewConfiguration.getLongPressTimeout().toLong())
      }
      MotionEvent.ACTION_MOVE -> {
        if (!moved && abs(event.x - downX) <= slop && abs(event.y - downY) <= slop) return true
        moved = true
        cancelPress()
        if (dragging) {
          rawX = event.rawX + dragX
          rawY = event.rawY + dragY
          host.removeCallbacks(scrollDrag)
          scrollDrag.run()
        }
      }
      MotionEvent.ACTION_UP -> {
        cancelPress()
        if (dragging) {
          endDrag()
          showActions(callbacks, tableIndex, tableCount)
        } else if (!moved) {
          cellAt(event.x, event.y)?.let { cell ->
            linkAt(cell.layout, (event.x - cell.left).toInt(), (event.y - cell.top).toInt())
              ?.let { callbacks.onLinkClick?.invoke(it) }
          }
        }
      }
      MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> {
        moved = true
        clear()
      }
    }
    return true
  }

  private fun cancelPress() {
    pendingPress?.let { host.removeCallbacks(it) }
    pendingPress = null
  }

  private fun beginDrag(dx: Float, dy: Float) {
    dragging = true
    dragX = dx
    dragY = dy
    host.parent?.requestDisallowInterceptTouchEvent(true)
  }

  private fun endDrag() {
    if (!dragging) return
    dragging = false
    host.removeCallbacks(scrollDrag)
    host.parent?.requestDisallowInterceptTouchEvent(false)
  }

  private fun grabHandle(): Boolean {
    val selected = range ?: return false
    fun distance(handle: Rect): Float {
      val dx = downX - handle.centerX()
      val dy = downY - handle.bottom
      return dx * dx + dy * dy
    }
    val first = distance(startHandle)
    val last = distance(endHandle)
    val target = 22f * density
    if (minOf(first, last) > target * target) return false
    val handle = if (first < last) startHandle else endHandle
    anchorStart = if (first < last) selected.end else selected.start
    anchorEnd = anchorStart
    beginDrag(handle.centerX() - downX, handle.centerY() - downY)
    dismissMenu()
    return true
  }

  // Re-evaluate the pointer in grid coordinates after the table or its timeline has scrolled.
  private val scrollDrag = object : Runnable {
    override fun run() {
      val selected = range ?: return
      if (!dragging || !host.getLocalVisibleRect(visible)) return
      host.getLocationOnScreen(location)
      val x = (rawX - location[0]).coerceIn(visible.left.toFloat(), visible.right - 1f)
      val y = (rawY - location[1]).coerceIn(visible.top.toFloat(), visible.bottom - 1f)
      val cell = cellAt(x, y)
      if (cell != null) {
        val offset = selected.table.entryFor(cell).start + cell.offsetAt(x, y)
        val next = selected.table.selection(minOf(anchorStart, offset), maxOf(anchorEnd, offset))
        if (next != null && (next.start != selected.start || next.end != selected.end)) {
          range = next
          host.invalidate()
        }
      }
      val margin = (18f * density).roundToInt()
      val rect = Rect(x.toInt(), y.toInt(), x.toInt() + 1, y.toInt() + 1)
      rect.inset(-margin, -margin)
      rect.intersect(0, 0, host.width, host.height)
      if (!visible.contains(rect) && host.requestRectangleOnScreen(rect, true)) {
        host.postOnAnimation(this)
      }
    }
  }

  fun draw(canvas: Canvas) {
    val selected = range ?: return
    paint.color = 0x554287F5
    for (index in selected.first..selected.last) {
      val entry = selected.table.entries[index]
      val cell = entry.cell
      val start = maxOf(0, selected.start - entry.start)
      val end = minOf(cell.layout.text.length, selected.end - entry.start)
      cell.layout.getSelectionPath(start, end, path)
      path.offset(cell.left.toFloat(), cell.top.toFloat())
      canvas.drawPath(path, paint)
    }
    paint.color = 0xFF4287F5.toInt()
    drawHandle(canvas, selected.startCell, selected.start, startHandle, true)
    drawHandle(canvas, selected.endCell, selected.end, endHandle, false)
  }

  private fun drawHandle(canvas: Canvas, entry: TableText.Entry, offset: Int, rect: Rect, first: Boolean) {
    val cell = entry.cell
    val layout = cell.layout
    val local = offset - entry.start
    val line = layout.getLineForOffset(if (first) local else local - 1)
    val x = cell.left + if (!first && layout.getLineForOffset(local) != line) {
      if (layout.getParagraphDirection(line) > 0) layout.getLineRight(line) else layout.getLineLeft(line)
    } else {
      layout.getPrimaryHorizontal(local)
    }
    val top = cell.top + layout.getLineTop(line)
    val bottom = cell.top + layout.getLineBottom(line)
    rect.set(x.toInt() - 1, top, x.toInt() + 1, bottom)
    canvas.drawRect(x - density, top.toFloat(), x + density, bottom.toFloat(), paint)
    val cx = x + if (first) -radius else radius
    canvas.drawCircle(
      cx.coerceIn(radius, host.width - radius),
      minOf(bottom + radius, host.height - radius),
      radius,
      paint,
    )
  }

  private fun showActions(callbacks: MarkdownCallbacks, tableIndex: Int, tableCount: Int) {
    mode = host.startActionMode(object : ActionMode.Callback2() {
      override fun onCreateActionMode(mode: ActionMode, menu: Menu): Boolean {
        menu.add(Menu.NONE, CITE, 0, callbacks.tableCiteLabel)
        menu.add(Menu.NONE, android.R.id.copy, 1, android.R.string.copy)
        menu.add(Menu.NONE, android.R.id.selectAll, 2, android.R.string.selectAll)
        return true
      }

      override fun onPrepareActionMode(mode: ActionMode, menu: Menu) = false

      override fun onActionItemClicked(mode: ActionMode, item: MenuItem): Boolean {
        val selected = range ?: return false
        when (item.itemId) {
          CITE -> selected.citation(tableIndex, tableCount)?.let { callbacks.onTableCite?.invoke(it) }
          android.R.id.copy -> {
            val text = selected.table.text.substring(selected.start, selected.end)
            val clipboard = host.context.getSystemService(ClipboardManager::class.java)
            clipboard?.setPrimaryClip(ClipData.newPlainText(null, text))
          }
          android.R.id.selectAll -> {
            range = selected.table.selection(0, selected.table.text.length)
            host.invalidate()
            mode.invalidateContentRect()
            return true
          }
          else -> return false
        }
        clear()
        return true
      }

      override fun onGetContentRect(mode: ActionMode, view: View, outRect: Rect) {
        outRect.set(startHandle)
        outRect.union(endHandle)
        if (host.getLocalVisibleRect(visible)) outRect.intersect(visible)
      }

      override fun onDestroyActionMode(mode: ActionMode) {
        if (this@MarkdownTableSelectionView.mode === mode) {
          this@MarkdownTableSelectionView.mode = null
          clear()
        }
      }
    }, ActionMode.TYPE_FLOATING)
  }

  private fun dismissMenu() {
    val previous = mode
    mode = null
    previous?.finish()
  }

  fun clear() {
    cancelPress()
    endDrag()
    dismissMenu()
    if (range == null) return
    range = null
    host.invalidate()
  }

  private companion object {
    const val CITE = 0x743363
  }
}
