<script lang="ts">
	import '../app.css';
</script>

<div class="app-container">
	<nav class="sidebar">
		<h1>UrbanLight</h1>
		<p class="subtitle">智能交通信控系统</p>
		<ul>
			<li><a href="/">仪表板</a></li>
			<li><a href="/intersections">路口管理</a></li>
			<li><a href="/timing">配时方案</a></li>
			<li><a href="/logs">日志中心</a></li>
		</ul>
	</nav>
	<main class="main-content">
		<slot />
	</main>
</div>
