package com.slot.app.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import kotlin.math.sin

private data class CrystalShard(
    val x: Float,
    val width: Float,
    val height: Float,
    val start: Float,
    val end: Float,
    val lean: Float,
)

private val SHARDS = listOf(
    CrystalShard(0.500f, 0.200f, 0.70f, 0.00f, 0.34f, 0.01f),
    CrystalShard(0.336f, 0.164f, 0.52f, 0.05f, 0.44f, -0.04f),
    CrystalShard(0.664f, 0.173f, 0.57f, 0.12f, 0.50f, 0.04f),
    CrystalShard(0.209f, 0.136f, 0.39f, 0.24f, 0.62f, -0.03f),
    CrystalShard(0.791f, 0.136f, 0.43f, 0.30f, 0.68f, 0.03f),
    CrystalShard(0.436f, 0.109f, 0.32f, 0.44f, 0.75f, -0.02f),
    CrystalShard(0.573f, 0.109f, 0.29f, 0.52f, 0.82f, 0.02f),
    CrystalShard(0.282f, 0.091f, 0.24f, 0.60f, 0.88f, -0.01f),
    CrystalShard(0.727f, 0.091f, 0.22f, 0.66f, 0.92f, 0.01f),
)

private fun easeOutCubic(value: Float): Float = 1f - (1f - value) * (1f - value) * (1f - value)

@Composable
fun CrystalCluster(
    progress: Float,
    running: Boolean,
    phase: String,
    modifier: Modifier = Modifier,
) {
    val animatedProgress by animateFloatAsState(
        targetValue = progress.coerceIn(0f, 1f),
        animationSpec = tween(durationMillis = 900, easing = LinearEasing),
        label = "crystal-progress",
    )
    val transition = rememberInfiniteTransition(label = "crystal")
    val shimmer by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 2800, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "crystal-shimmer",
    )
    val pulse = if (running) shimmer else 0.5f
    val baseHue = when (phase) {
        "short" -> 172f
        "long" -> 286f
        else -> 232f
    }

    Canvas(modifier = modifier) {
        val width = size.width
        val height = size.height
        val ground = height * 0.92f
        val glowHue = (baseHue + animatedProgress * 110f) % 360f

        drawOval(
            color = Color.hsv(glowHue, 0.80f, 0.62f).copy(alpha = 0.12f + 0.06f * pulse),
            topLeft = Offset(width * 0.08f, ground - height * 0.06f),
            size = Size(width * 0.84f, height * 0.13f),
        )

        SHARDS.forEachIndexed { index, shard ->
            val local = ((animatedProgress - shard.start) / (shard.end - shard.start)).coerceIn(0f, 1f)
            if (local <= 0f) return@forEachIndexed
            val grow = easeOutCubic(local)
            val cx = shard.x * width
            val shardWidth = shard.width * width
            val shardHeight = shard.height * height * grow
            val shardHue = (glowHue + index * 9f) % 360f
            val top = Color.hsv(shardHue, 0.58f, 0.80f)
            val bottom = Color.hsv((shardHue + 20f) % 360f, 0.68f, 0.46f)
            val half = shardWidth / 2f
            val shoulderY = ground - shardHeight * 0.45f
            val tipX = cx + shard.lean * width

            val path = Path().apply {
                moveTo(tipX, ground - shardHeight)
                lineTo(cx + half, shoulderY)
                lineTo(cx + shardWidth * 0.38f, ground)
                lineTo(cx - shardWidth * 0.38f, ground)
                lineTo(cx - half, shoulderY)
                close()
            }
            drawPath(
                path = path,
                brush = Brush.verticalGradient(
                    colors = listOf(top, bottom),
                    startY = ground - shardHeight,
                    endY = ground,
                ),
            )
            drawPath(
                path = path,
                color = Color.White.copy(alpha = 0.16f),
                style = Stroke(width = 0.8.dp.toPx()),
            )

            val facet = Path().apply {
                moveTo(tipX, ground - shardHeight)
                lineTo(cx - half, shoulderY)
                lineTo(cx - shardWidth * 0.24f, ground)
                lineTo(cx, ground)
                close()
            }
            drawPath(facet, Color.White.copy(alpha = 0.15f))
        }

        // Seed cluster, always visible.
        val seeds = listOf(
            0.45f to (0.055f to 0.115f),
            0.50f to (0.078f to 0.170f),
            0.55f to (0.059f to 0.125f),
        )
        seeds.forEachIndexed { index, seed ->
            val seedX = seed.first * width
            val seedWidth = seed.second.first * width
            val seedHeight = seed.second.second * height
            val half = seedWidth / 2f
            val shoulder = ground - seedHeight * 0.45f
            val path = Path().apply {
                moveTo(seedX, ground - seedHeight)
                lineTo(seedX + half, shoulder)
                lineTo(seedX + seedWidth * 0.38f, ground)
                lineTo(seedX - seedWidth * 0.38f, ground)
                lineTo(seedX - half, shoulder)
                close()
            }
            val seedHue = (baseHue + index * 10f + animatedProgress * 110f) % 360f
            drawPath(path, Color.hsv(seedHue, 0.70f, 0.62f))
            drawPath(path, Color.White.copy(alpha = 0.10f), style = Stroke(width = 0.6.dp.toPx()))
        }

        if (running) {
            val sparkles = listOf(
                Triple(0.26f, 0.66f, 0.0f),
                Triple(0.41f, 0.48f, 0.9f),
                Triple(0.60f, 0.55f, 1.8f),
                Triple(0.72f, 0.70f, 2.6f),
                Triple(0.50f, 0.38f, 3.4f),
            )
            sparkles.forEach { (x, y, delay) ->
                val wave = (sin((shimmer * 2f * Math.PI + delay).toDouble()) + 1.0) / 2.0
                val alpha = (wave * 0.75).toFloat()
                val radius = (0.8f + wave.toFloat() * 0.7f).dp.toPx()
                drawCircle(
                    color = Color.hsv((glowHue + 30f) % 360f, 0.9f, 0.82f).copy(alpha = alpha),
                    radius = radius,
                    center = Offset(x * width, y * height + (1f - wave.toFloat()) * 3.dp.toPx()),
                )
            }
        }
    }
}
