package com.margelo.nitro.app.t3markdown

import android.content.Context
import android.text.Layout
import android.text.StaticLayout
import android.util.TypedValue
import android.view.ActionMode
import android.view.Menu
import android.view.MenuItem
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.widget.TextView
import kotlin.math.abs

internal data class MarkdownTableCell(
  val row: Int,
  val column: Int,
  val left: Int,
  val top: Int,
  val layout: StaticLayout,
)

/** Replaces just the pressed cell's drawn text with a native selection surface. */
internal class MarkdownTableSelectionView(private val host: ViewGroup) {
  private var cell: MarkdownTableCell? = null
  private var editor: SelectableCell? = null

  fun covers(row: Int, column: Int): Boolean = cell?.let { it.row == row && it.column == column } == true

  fun show(
    next: MarkdownTableCell?,
    label: String,
    openLink: (String) -> Unit,
    cite: (MarkdownTableCell, Int, Int) -> Unit,
  ) {
    if (next != null && covers(next.row, next.column)) return
    clear()
    if (next == null) return
    val view = editor ?: SelectableCell(host.context).also { editor = it }
    cell = next
    view.bind(next.layout, label, openLink) { start, end -> cite(next, start, end) }
    host.addView(view)
    layout()
    host.invalidate()
  }

  fun layout() {
    val shown = cell ?: return
    val view = editor ?: return
    val width = shown.layout.width
    val height = shown.layout.height
    view.measure(
      View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY),
    )
    view.layout(shown.left, shown.top, shown.left + width, shown.top + height)
  }

  fun clear() {
    if (cell == null) return
    cell = null
    editor?.let { view ->
      view.unbind()
      host.removeView(view)
    }
    host.invalidate()
  }

  private class SelectableCell(context: Context) : TextView(context) {
    private var mode: ActionMode? = null
    private var citeLabel = ""
    private var cite: ((Int, Int) -> Unit)? = null
    private var openLink: ((String) -> Unit)? = null
    private var downX = 0f
    private var downY = 0f
    private var moved = false
    private val slop = ViewConfiguration.get(context).scaledTouchSlop

    init {
      setTextIsSelectable(true)
      setPadding(0, 0, 0, 0)
      includeFontPadding = false
      breakStrategy = Layout.BREAK_STRATEGY_SIMPLE
      customSelectionActionModeCallback = object : ActionMode.Callback {
        override fun onCreateActionMode(actionMode: ActionMode, menu: Menu): Boolean {
          if (cite == null) return false
          mode = actionMode
          menu.add(Menu.NONE, CITE, Menu.NONE, citeLabel)
            .setShowAsAction(MenuItem.SHOW_AS_ACTION_IF_ROOM)
          return true
        }

        override fun onPrepareActionMode(actionMode: ActionMode, menu: Menu): Boolean = false

        override fun onActionItemClicked(actionMode: ActionMode, item: MenuItem): Boolean {
          if (item.itemId != CITE) return false
          val start = minOf(selectionStart, selectionEnd)
          val end = maxOf(selectionStart, selectionEnd)
          if (start >= 0 && end <= text.length && start < end) cite?.invoke(start, end)
          actionMode.finish()
          return true
        }

        override fun onDestroyActionMode(actionMode: ActionMode) {
          if (mode === actionMode) mode = null
        }
      }
    }

    fun bind(layout: StaticLayout, label: String, onLink: (String) -> Unit, onCite: (Int, Int) -> Unit) {
      citeLabel = label
      cite = onCite
      openLink = onLink
      setTextColor(layout.paint.color)
      setTextSize(TypedValue.COMPLEX_UNIT_PX, layout.paint.textSize)
      textAlignment = when (layout.alignment) {
        Layout.Alignment.ALIGN_CENTER -> View.TEXT_ALIGNMENT_CENTER
        Layout.Alignment.ALIGN_OPPOSITE -> View.TEXT_ALIGNMENT_TEXT_END
        else -> View.TEXT_ALIGNMENT_TEXT_START
      }
      text = layout.text
    }

    fun unbind() {
      cite = null
      openLink = null
      mode?.finish()
      clearFocus()
      text = ""
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
      var link: String? = null
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          downX = event.x
          downY = event.y
          moved = false
        }
        MotionEvent.ACTION_MOVE ->
          moved = moved || abs(event.x - downX) > slop || abs(event.y - downY) > slop
        MotionEvent.ACTION_UP -> {
          if (!moved && mode == null && event.eventTime - event.downTime < ViewConfiguration.getLongPressTimeout()) {
            link = layout?.let { linkAt(it, event.x.toInt(), event.y.toInt()) }
          }
        }
      }
      val handled = super.onTouchEvent(event)
      if (link != null) openLink?.invoke(link)
      return handled || link != null
    }

    companion object {
      private const val CITE = 0x743363
    }
  }
}
