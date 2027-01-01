package dev.nir8.ailauncher

import android.content.Context
import android.content.Intent
import android.content.pm.ResolveInfo
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.delay

// NIR8 AI Launcher home activity; the HOME intent filter makes this a real launcher.
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { LauncherScreen() }
    }
}

private val Void = Color(0xFF050811)
private val Panel = Color(0xFF101A2A)
private val Cyan = Color(0xFF57E6F5)
private val Blue = Color(0xFF668CFF)
private val Muted = Color(0xFF91A3B9)

@Composable
private fun LauncherScreen() {
    val context = LocalContext.current
    var showApps by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var showSettings by remember { mutableStateOf(false) }
    var showSearch by remember { mutableStateOf(false) }
    var webQuery by remember { mutableStateOf("") }
    val prefs = remember { context.getSharedPreferences("launcher_prefs", Context.MODE_PRIVATE) }
    var favoritePackages by remember { mutableStateOf(prefs.getStringSet("favorites", mutableSetOf())?.toSet() ?: emptySet()) }
    val toggleFavorite: (String) -> Unit = { packageName ->
        val next = if (packageName in favoritePackages) favoritePackages - packageName else favoritePackages + packageName
        favoritePackages = next
        prefs.edit().putStringSet("favorites", next.toMutableSet()).apply()
    }
    var now by remember { mutableStateOf(Date()) }
    LaunchedEffect(Unit) {
        while (true) {
            now = Date()
            delay(60_000L)
        }
    }
    val apps = remember(showApps) {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        context.packageManager.queryIntentActivities(intent, 0)
            .filter { it.activityInfo.packageName != context.packageName }
            .sortedBy { it.loadLabel(context.packageManager).toString().lowercase() }
    }
    val favoriteApps = apps.filter { it.activityInfo.packageName in favoritePackages }

    MaterialTheme(colorScheme = darkColorScheme(
        background = Void, surface = Panel, primary = Cyan,
        onBackground = Color.White, onSurface = Color.White
    )) {
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color(0xFF101C31), Void, Color(0xFF080D18)))
            )
        ) {
            Column(
                Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(horizontal = 22.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Spacer(Modifier.height(26.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("NIR8  /  AI", color = Cyan, fontSize = 12.sp, letterSpacing = 3.sp, fontWeight = FontWeight.Bold)
                        Text(SimpleDateFormat("EEEE, d MMMM", Locale.getDefault()).format(now),
                            color = Muted, fontSize = 13.sp)
                    }
                    IconButton(onClick = { showSettings = !showSettings }) {
                        Icon(Icons.Default.Settings, contentDescription = "Launcher settings", tint = Muted)
                    }
                }
                Spacer(Modifier.height(34.dp))
                Text(SimpleDateFormat("h:mm", Locale.getDefault()).format(now), color = Color.White, fontSize = 54.sp, fontWeight = FontWeight.Light, letterSpacing = 2.sp)
                Spacer(Modifier.height(22.dp))
                Box(contentAlignment = Alignment.Center, modifier = Modifier.size(190.dp)) {
                    Box(Modifier.size(184.dp).background(
                        Brush.radialGradient(listOf(Color(0x4457E6F5), Color(0x11668CFF), Color.Transparent)),
                        CircleShape
                    ))
                    Box(Modifier.size(124.dp).background(
                        Brush.linearGradient(listOf(Color(0xFF1B4560), Color(0xFF15203A), Color(0xFF111827))),
                        CircleShape
                    ), contentAlignment = Alignment.Center) {
                        Text("AI", color = Color.White, fontSize = 38.sp, fontWeight = FontWeight.Light, letterSpacing = 5.sp)
                    }
                    Text("●", color = Cyan, fontSize = 10.sp, modifier = Modifier.align(Alignment.TopEnd).padding(26.dp))
                }
                Spacer(Modifier.height(24.dp))
                Text("Your intelligence,\none tap away.", color = Color.White, fontSize = 25.sp,
                    lineHeight = 32.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
                Spacer(Modifier.height(28.dp))
                Surface(
                    modifier = Modifier.fillMaxWidth().height(58.dp).clickable { openChatGPT(context) },
                    shape = RoundedCornerShape(30.dp),
                    color = Color(0xFF18283B),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0x6657E6F5))
                ) {
                    Row(Modifier.fillMaxSize().padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Chat, contentDescription = null, tint = Cyan)
                        Spacer(Modifier.width(12.dp))
                        Text("Ask ChatGPT anything", color = Color(0xFFD7E5F2), modifier = Modifier.weight(1f))
                        Icon(Icons.Default.Mic, contentDescription = "Open ChatGPT voice", tint = Cyan)
                    }
                }
                Spacer(Modifier.height(24.dp))
                if (showSettings) {
                    Surface(Modifier.fillMaxWidth(), color = Panel, shape = RoundedCornerShape(18.dp)) {
                        Column(Modifier.padding(16.dp)) {
                            Text("Launcher settings", color = Cyan, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(8.dp))
                            Text("Set NIR8 AI Launcher as your default Home app in Android Settings. Your previous launcher remains available.", color = Muted, fontSize = 13.sp)
                            TextButton(onClick = {
                                val i = Intent(android.provider.Settings.ACTION_HOME_SETTINGS)
                                runCatching { context.startActivity(i) }
                            }) { Text("Choose default Home app") }
                        }
                    }
                } else {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                        QuickAction("Apps", Icons.Default.Apps) { showApps = true }
                        QuickAction("ChatGPT", Icons.Default.Chat) { openChatGPT(context) }
                        QuickAction("Search", Icons.Default.Search) { showSearch = true }
                    }
                    Spacer(Modifier.height(18.dp))
                    Text("YOUR DOCK", color = Cyan, fontSize = 10.sp, letterSpacing = 2.sp, fontWeight = FontWeight.Bold)
                    if (favoriteApps.isEmpty()) {
                        Text("Open Apps and long-press an app to pin it here.", color = Muted, fontSize = 11.sp,
                            textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
                    } else {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                            favoriteApps.take(5).forEach { info ->
                                AppTile(info) { toggleFavorite(info.activityInfo.packageName) }
                            }
                        }
                    }
                }
                Spacer(Modifier.weight(1f))
                Text("NIR8  •  BUILT FOR YOUR DEVICE", color = Color(0xFF60758D),
                    fontSize = 10.sp, letterSpacing = 2.sp, modifier = Modifier.padding(bottom = 18.dp))
            }
            if (showApps) {
                Surface(Modifier.fillMaxSize(), color = Void) {
                    Column(Modifier.fillMaxSize().statusBarsPadding().padding(20.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("APPLICATIONS", color = Cyan, fontWeight = FontWeight.Bold, letterSpacing = 2.sp, modifier = Modifier.weight(1f))
                            TextButton(onClick = { showApps = false }) { Text("CLOSE") }
                        }
                        OutlinedTextField(value = query, onValueChange = { query = it }, modifier = Modifier.fillMaxWidth(),
                            placeholder = { Text("Find an app") }, singleLine = true)
                        Text("Long-press an app to add or remove it from your dock.", color = Muted, fontSize = 11.sp,
                            modifier = Modifier.padding(top = 6.dp, bottom = 10.dp))
                        val filtered = apps.filter {
                            it.loadLabel(context.packageManager).toString().contains(query, true)
                        }
                        LazyVerticalGrid(columns = GridCells.Fixed(4), verticalArrangement = Arrangement.spacedBy(18.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(filtered) { info -> AppTile(info) { toggleFavorite(info.activityInfo.packageName) } }
                        }
                    }
                }
            }
            if (showSearch) {
                AlertDialog(
                    onDismissRequest = { showSearch = false },
                    title = { Text("Search the web") },
                    text = {
                        OutlinedTextField(
                            value = webQuery,
                            onValueChange = { webQuery = it },
                            modifier = Modifier.fillMaxWidth(),
                            placeholder = { Text("What are you looking for?") },
                            singleLine = true
                        )
                    },
                    confirmButton = {
                        TextButton(onClick = {
                            searchWeb(context, webQuery)
                            showSearch = false
                        }, enabled = webQuery.isNotBlank()) { Text("SEARCH") }
                    },
                    dismissButton = {
                        TextButton(onClick = { showSearch = false }) { Text("CANCEL") }
                    },
                    containerColor = Panel,
                    titleContentColor = Color.White,
                    textContentColor = Muted
                )
            }
        }
    }
}

@Composable
private fun QuickAction(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, action: () -> Unit) {
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.clickable { action() }.padding(8.dp)) {
        Surface(shape = CircleShape, color = Color(0xFF172A40), modifier = Modifier.size(54.dp)) {
            Box(contentAlignment = Alignment.Center) { Icon(icon, contentDescription = label, tint = Cyan) }
        }
        Spacer(Modifier.height(7.dp))
        Text(label, color = Muted, fontSize = 12.sp)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun AppTile(info: ResolveInfo, onLongPress: () -> Unit) {
    val context = LocalContext.current
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.combinedClickable(
        onClick = {
            val launch = context.packageManager.getLaunchIntentForPackage(info.activityInfo.packageName)
            if (launch != null) context.startActivity(launch)
        },
        onLongClick = onLongPress
    ).padding(8.dp)) {
        val icon = info.loadIcon(context.packageManager)
        Surface(shape = RoundedCornerShape(14.dp), color = Panel, modifier = Modifier.size(52.dp)) {
            Box(contentAlignment = Alignment.Center) {
                androidx.compose.foundation.Image(
                    painter = drawablePainter(icon),
                    contentDescription = info.loadLabel(context.packageManager).toString()
                )
            }
        }
        Spacer(Modifier.height(5.dp))
        Text(info.loadLabel(context.packageManager).toString(), color = Color.White, fontSize = 10.sp,
            maxLines = 2, textAlign = TextAlign.Center)
    }
}

private fun searchWeb(context: Context, query: String) {
    val cleaned = query.trim()
    if (cleaned.isEmpty()) return
    val searchIntent = Intent(Intent.ACTION_WEB_SEARCH)
        .putExtra(android.app.SearchManager.QUERY, cleaned)
    try {
        context.startActivity(searchIntent)
    } catch (_: Exception) {
        context.startActivity(
            Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=${Uri.encode(cleaned)}"))
        )
    }
}

private fun openChatGPT(context: Context) {
    val launch = context.packageManager.getLaunchIntentForPackage("com.openai.chatgpt")
    if (launch != null) context.startActivity(launch)
    else context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://chatgpt.com")))
}

@Composable
private fun drawablePainter(drawable: android.graphics.drawable.Drawable): androidx.compose.ui.graphics.painter.Painter {
    return remember(drawable) {
        val bitmap = android.graphics.Bitmap.createBitmap(
            drawable.intrinsicWidth.coerceAtLeast(1), drawable.intrinsicHeight.coerceAtLeast(1),
            android.graphics.Bitmap.Config.ARGB_8888
        )
        val canvas = android.graphics.Canvas(bitmap)
        drawable.setBounds(0, 0, canvas.width, canvas.height)
        drawable.draw(canvas)
        androidx.compose.ui.graphics.painter.BitmapPainter(bitmap.asImageBitmap())
    }
}
