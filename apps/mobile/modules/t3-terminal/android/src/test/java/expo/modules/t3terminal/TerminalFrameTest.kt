package expo.modules.t3terminal

import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

class TerminalFrameTest {
  private fun encode(cells: List<ByteArray>): ByteArray {
    val buffer =
      ByteBuffer.allocate(32 + cells.sumOf { 12 + it.size }).order(ByteOrder.LITTLE_ENDIAN)
    buffer.putInt(0x54563354)
    buffer.putShort(1)
    buffer.putShort(cells.size.toShort())
    buffer.putShort(1)
    buffer.putShort(2)
    buffer.putShort(0)
    buffer.put(1)
    buffer.put(3)
    buffer.put(1)
    buffer.put(0)
    buffer.putInt(0x123456)
    buffer.putInt(0x234567)
    buffer.putInt(0x345678)
    cells.forEachIndexed { index, bytes ->
      buffer.putInt(index)
      buffer.putInt(index + 1)
      buffer.putShort(index.toShort())
      buffer.putShort(bytes.size.toShort())
      buffer.put(bytes)
    }
    return buffer.array().copyOf(buffer.position())
  }

  @Test
  fun decodesAsciiAndUtf8WithUnchangedCellBoundaries() {
    val cells = (0..255).map { byteArrayOf(it.toByte()) } + listOf(
      byteArrayOf(),
      "é".toByteArray(Charsets.UTF_8),
      "漢".toByteArray(Charsets.UTF_8),
      "🙂".toByteArray(Charsets.UTF_8),
      "ab".toByteArray(Charsets.UTF_8),
      byteArrayOf(0xE2.toByte(), 0x82.toByte()),
      byteArrayOf(0xC0.toByte(), 0xAF.toByte()),
      byteArrayOf(0x80.toByte(), 0x41),
      byteArrayOf(0x41),
    )
    val encoded = encode(cells)
    val frame = requireNotNull(TerminalFrame.decode(encoded))
    val repeat = requireNotNull(TerminalFrame.decode(encoded))
    assertEquals(cells.size, frame.cols)
    assertEquals(1, frame.rows)
    assertEquals(2, frame.cursorX)
    assertEquals(0, frame.cursorY)
    assertEquals(true, frame.cursorVisible)
    assertEquals(3, frame.cursorStyle)
    assertEquals(true, frame.cursorBlinking)
    assertEquals(0x123456, frame.foreground)
    assertEquals(0x234567, frame.background)
    assertEquals(0x345678, frame.cursorColor)
    assertArrayEquals(cells.map { String(it, Charsets.UTF_8) }.toTypedArray(), frame.cellText)
    assertArrayEquals(IntArray(cells.size) { it }, frame.cellForegrounds)
    assertArrayEquals(IntArray(cells.size) { it + 1 }, frame.cellBackgrounds)
    assertArrayEquals(IntArray(cells.size) { it }, frame.cellFlags)
    for (index in 0..127) {
      assertSame(frame.cellText[index], repeat.cellText[index])
    }
  }

  @Test
  fun rejectsTruncatedCellHeaderAndUtf8Payload() {
    val encoded = encode(listOf(byteArrayOf(0x41), "🙂".toByteArray(Charsets.UTF_8)))
    assertNotNull(TerminalFrame.decode(encoded))
    for (length in 0 until encoded.size) {
      assertNull(
        "accepted truncated frame at $length bytes",
        TerminalFrame.decode(encoded.copyOf(length))
      )
    }
  }
}
